// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {SLABond, ITapeOut} from "../contracts/SLABond.sol";

interface Vm {
    function addr(uint256) external returns (address);
    function sign(uint256, bytes32) external returns (uint8, bytes32, bytes32);
    function deal(address, uint256) external;
    function warp(uint256) external;
    function expectRevert(bytes4) external;
    function readFile(string calldata) external view returns (string memory);
    function parseJsonBytes(string calldata, string calldata) external pure returns (bytes memory);
    function envOr(string calldata, bool) external returns (bool);
    function createSelectFork(string calldata, uint256) external returns (uint256);
}

contract NetlistFixture is ITapeOut {
    bytes private data;
    constructor(bytes memory netlist) { data = netlist; }

    function eval(uint256, bytes calldata) external pure returns (bytes memory) {
        revert("sequential fixture");
    }

    function step(uint256, bytes calldata state, bytes calldata input)
        external view returns (bytes memory, bytes memory)
    {
        bytes memory code = data;
        bool[] memory signals = new bool[](16 + code.length / 4);
        signals[1] = true;
        uint256 uptime = uint8(input[0]) | (uint256(uint8(input[1])) << 8);
        for (uint256 i; i < 14; ++i) signals[2 + i] = uptime & (1 << i) != 0;
        uint256 cursor = 16;
        uint256 feedback;
        for (uint256 i; i < code.length;) {
            uint8 op = uint8(code[i++]);
            uint256 a = wire(code, i);
            i += 3;
            if (op == 1) {
                feedback = a;
                signals[cursor++] = state[0] != 0;
            } else {
                signals[cursor++] = !(signals[a] && signals[wire(code, i)]);
                i += 3;
            }
        }
        uint16 result;
        for (uint256 bit; bit < 14; ++bit) {
            if (signals[cursor - 14 + bit]) result |= uint16(1 << bit);
        }
        return (abi.encodePacked(uint8(signals[feedback] ? 1 : 0)),
            abi.encodePacked(uint8(result), uint8(result >> 8)));
    }

    function wire(bytes memory code, uint256 i) private pure returns (uint256) {
        return (uint256(uint8(code[i])) << 16) | (uint256(uint8(code[i+1])) << 8) | uint8(code[i+2]);
    }
}

contract SLABondTest {
    Vm private constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    SLABond private bond;
    bool private attemptReentry;
    bool private reentrySucceeded;

    receive() external payable {
        if (attemptReentry) {
            (reentrySucceeded,) = address(bond).call(abi.encodeCall(bond.claim, (payable(address(this)))));
        }
    }

    function scalar(uint256 i) private pure returns (uint256) {
        return uint256(keccak256(abi.encode("local test only", i))) >> 1;
    }

    function setUp() external {
        bytes memory netlist = vm.parseJsonBytes(vm.readFile("test/circuit.json"), ".netlist");
        ITapeOut cpu = new NetlistFixture(netlist);
        address[3] memory probes = [vm.addr(scalar(1)), vm.addr(scalar(2)), vm.addr(scalar(3))];
        vm.deal(address(this), 10 ether);
        bond = new SLABond{value: 1 ether}(address(this), probes, cpu, 1, true, 1 ether, 60, 2, 60);
    }

    function sign(uint256 number, uint256 period, uint16 uptime) private returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(scalar(number), bond.digest(period, uptime, 10));
        return abi.encodePacked(r, s, v);
    }

    function testSettlementAndReentry() external {
        bond.deposit{value: 1 ether}();
        vm.warp(bond.start() + 60);
        bytes memory first = sign(1, 0, 9800);
        bytes memory second = sign(2, 0, 9800);
        vm.expectRevert(SLABond.InvalidAttestation.selector);
        bond.settle(0, 9800, 10, first, first);
        bond.settle(0, 9800, 10, first, second);
        require(bond.claimable() == 0.25 ether);
        vm.expectRevert(SLABond.InvalidPeriod.selector);
        bond.settle(0, 9800, 10, first, second);
        vm.warp(bond.start() + 120);
        bond.settle(1, 9800, 10, sign(1, 1, 9800), sign(3, 1, 9800));
        require(bond.claimable() == 0.75 ether);
        attemptReentry = true;
        uint256 beforeClaim = address(this).balance;
        bond.claim(payable(address(this)));
        require(!reentrySucceeded && address(this).balance - beforeClaim == 0.75 ether);
        vm.expectRevert(SLABond.NothingToWithdraw.selector);
        bond.claim(payable(address(this)));
        vm.expectRevert(SLABond.InvalidPeriod.selector);
        bond.refund(payable(address(this)));
        vm.warp(bond.expires());
        bond.refund(payable(address(this)));
        require(address(bond).balance == 0);
    }

    function testFuzzCredit(uint256 cap, uint256 balance, uint16 a, uint16 b) external {
        uint256 low = uint256(a) % 10001;
        uint256 high = uint256(b) % 10001;
        if (low > high) (low, high) = (high, low);
        CreditHarness harness = new CreditHarness{value: 1}(bond.processor());
        uint256 x = harness.credit(cap, balance, low);
        uint256 y = harness.credit(cap, balance, high);
        require(x <= y && y <= balance && y <= cap);
    }

    function testForkReadOnly() external {
        if (!vm.envOr("CHIPSLA_FORK_TEST", false)) return;
        vm.createSelectFork("https://rpc.xlayer.tech", 76779498);
        ITapeOut cpu = ITapeOut(0xF9bBdc7f678eb3A49D338ffAcDaaD9339de50a0F);
        require(keccak256(cpu.eval(2, hex"01234567")) == keccak256(hex"468a"));
        (bytes memory state, bytes memory output) =
            ITapeOut(0x839bdD6fa7A66416A609A735e11DE5411B98574e).step(4, hex"00", hex"");
        require(state.length == 1 && output.length == 1);
    }
}

contract CreditHarness is SLABond {
    constructor(ITapeOut cpu) payable SLABond(
        address(1), [address(2), address(3), address(4)], cpu, 0, false, 1, 1, 1, 1
    ) {}
    function credit(uint256 cap, uint256 balance, uint256 rate) external pure returns (uint256) {
        return creditFor(cap, balance, rate);
    }
}

