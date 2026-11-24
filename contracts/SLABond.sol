// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

interface ITapeOut {
    function eval(uint256 id, bytes calldata input) external view returns (bytes memory);
    function step(uint256 id, bytes calldata state, bytes calldata input)
        external view returns (bytes memory nextState, bytes memory output);
}

contract SLABond {
    error InvalidConfiguration();
    error InvalidPeriod();
    error InvalidAttestation();
    error InvalidCircuitResult();
    error Unauthorized();
    error NothingToWithdraw();
    error TransferFailed();

    bytes32 public constant MEASUREMENT_TYPEHASH = keccak256(
        "Measurement(uint256 period,uint16 uptimeBps,uint32 latencyMs)"
    );
    bytes32 private constant DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );

    address public immutable provider;
    address public immutable customer;
    ITapeOut public immutable processor;
    uint256 public immutable circuitId;
    bool public immutable sequential;
    uint256 public immutable periodCap;
    uint256 public immutable start;
    uint256 public immutable periodSeconds;
    uint256 public immutable periodCount;
    uint256 public immutable expires;
    mapping(address => bool) public probes;

    uint256 public remaining;
    uint256 public claimable;
    uint256 public nextPeriod;
    bytes1 public latch;
    bool private locked;

    event Deposited(uint256 amount);
    event Settled(uint256 indexed period, uint16 uptimeBps, uint32 latencyMs, uint256 credit);
    event Claimed(address indexed recipient, uint256 amount);
    event Refunded(address indexed recipient, uint256 amount);

    constructor(
        address beneficiary, address[3] memory signers, ITapeOut cpu, uint256 id,
        bool useLatch, uint256 cap, uint32 duration, uint32 count, uint32 grace
    ) payable {
        if (beneficiary == address(0) || address(cpu).code.length == 0 || cap == 0 ||
            duration == 0 || count == 0 || grace == 0 || msg.value == 0) revert InvalidConfiguration();
        for (uint256 i; i < signers.length; ++i) {
            if (signers[i] == address(0) || probes[signers[i]]) revert InvalidConfiguration();
            probes[signers[i]] = true;
        }
        provider = msg.sender;
        customer = beneficiary;
        processor = cpu;
        circuitId = id;
        sequential = useLatch;
        periodCap = cap;
        start = block.timestamp;
        periodSeconds = duration;
        periodCount = count;
        expires = block.timestamp + uint256(duration) * count + grace;
        remaining = msg.value;
        emit Deposited(msg.value);
    }

    modifier guarded() {
        if (locked) revert Unauthorized();
        locked = true;
        _;
        locked = false;
    }

    function deposit() external payable {
        if (msg.sender != provider) revert Unauthorized();
        if (block.timestamp >= expires || msg.value == 0) revert InvalidPeriod();
        remaining += msg.value;
        emit Deposited(msg.value);
    }

    function digest(uint256 period, uint16 uptimeBps, uint32 latencyMs) public view returns (bytes32) {
        bytes32 domain = keccak256(abi.encode(
            DOMAIN_TYPEHASH, keccak256("ChipSLA"), keccak256("1"), block.chainid, address(this)
        ));
        return keccak256(abi.encodePacked(
            hex"1901", domain, keccak256(abi.encode(MEASUREMENT_TYPEHASH, period, uptimeBps, latencyMs))
        ));
    }

    function settle(
        uint256 period, uint16 uptimeBps, uint32 latencyMs, bytes calldata first, bytes calldata second
    ) external guarded {
        if (period != nextPeriod || period >= periodCount || uptimeBps > 10000 ||
            block.timestamp < start + (period + 1) * periodSeconds || block.timestamp >= expires) {
            revert InvalidPeriod();
        }
        bytes32 hash = digest(period, uptimeBps, latencyMs);
        address signerA = recover(hash, first);
        address signerB = recover(hash, second);
        if (signerA == signerB || !probes[signerA] || !probes[signerB]) revert InvalidAttestation();

        bytes memory input = abi.encodePacked(uint8(uptimeBps), uint8(uptimeBps >> 8));
        bytes memory output;
        if (sequential) {
            bytes memory state;
            (state, output) = processor.step(circuitId, abi.encodePacked(latch), input);
            if (state.length != 1 || uint8(state[0]) > 1) revert InvalidCircuitResult();
            latch = state[0];
        } else {
            output = processor.eval(circuitId, input);
        }
        if (output.length != 2) revert InvalidCircuitResult();
        uint256 rate = uint8(output[0]) | (uint256(uint8(output[1])) << 8);
        if (rate > 10000) revert InvalidCircuitResult();
        uint256 credit = creditFor(periodCap, remaining, rate);
        remaining -= credit;
        claimable += credit;
        nextPeriod = period + 1;
        emit Settled(period, uptimeBps, latencyMs, credit);
    }

    function creditFor(uint256 cap, uint256 balance, uint256 rate) internal pure returns (uint256) {
        uint256 credit = (cap / 10000) * rate + ((cap % 10000) * rate) / 10000;
        return credit < balance ? credit : balance;
    }

    function recover(bytes32 hash, bytes calldata signature) private pure returns (address) {
        if (signature.length != 65) revert InvalidAttestation();
        bytes32 r = bytes32(signature[0:32]);
        bytes32 s = bytes32(signature[32:64]);
        uint8 v = uint8(signature[64]);
        if (uint256(s) > 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0 ||
            (v != 27 && v != 28)) revert InvalidAttestation();
        return ecrecover(hash, v, r, s);
    }

    function claim(address payable recipient) external guarded {
        if (msg.sender != customer || recipient == address(0)) revert Unauthorized();
        uint256 amount = claimable;
        claimable = 0;
        pay(recipient, amount);
        emit Claimed(recipient, amount);
    }

    function refund(address payable recipient) external guarded {
        if (msg.sender != provider || recipient == address(0)) revert Unauthorized();
        if (block.timestamp < expires) revert InvalidPeriod();
        uint256 amount = remaining;
        remaining = 0;
        pay(recipient, amount);
        emit Refunded(recipient, amount);
    }

    function pay(address payable recipient, uint256 amount) private {
        if (amount == 0) revert NothingToWithdraw();
        (bool sent,) = recipient.call{value: amount}("");
        if (!sent) revert TransferFailed();
    }
}
