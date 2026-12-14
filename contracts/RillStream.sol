// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

/// @notice Native-currency streams with no administrator, fees, or upgradeability.
/// @dev V3 adds atomic batch withdrawals, scheduled starts, non-cancellable streams,
///      and recipient key rotation (for hardware wallets or future post-quantum accounts).
contract RillStream {
    struct Payout {
        address recipient;
        uint256 amount;
        uint64 duration;
        string label;
    }
    struct Stream {
        address sender;
        address recipient;
        uint256 deposit;
        uint256 withdrawn;
        uint256 refunded;
        uint64 startTime;
        uint64 endTime;
        uint64 cancelledAt;
    }

    event StreamCreated(uint256 indexed streamId, address indexed sender, address indexed recipient, uint256 deposit, uint64 startTime, uint64 endTime);
    event Withdrawal(uint256 indexed streamId, address indexed recipient, uint256 amount);
    event StreamCancelled(uint256 indexed streamId, address indexed sender, uint256 refund, uint64 cancelledAt);
    event RecipientTransferred(uint256 indexed streamId, address indexed previousRecipient, address indexed newRecipient);

    error InvalidRecipient();
    error InvalidDeposit();
    error InvalidDuration();
    error InvalidStartTime();
    error InvalidPageLimit();
    error StreamNotFound();
    error Unauthorized();
    error NothingToWithdraw();
    error StreamEnded();
    error StreamNotCancellable();
    error TransferFailed();
    error ReentrantCall();
    error InvalidBatch();
    error InvalidLabel();
    error DepositMismatch();

    uint64 private constant MIN_DURATION = 60;
    uint64 private constant MAX_DURATION = 365 days;
    uint64 private constant MAX_START_DELAY = 365 days;
    uint256 private constant MAX_BATCH = 25;

    // Storage slot 0 preserved for _streams.
    mapping(uint256 => Stream) private _streams;
    mapping(address => uint256[]) private _walletStreams;
    uint256 private _nextId = 1;
    uint256 private _lock = 1;
    mapping(uint256 => string) public streamLabel;
    mapping(uint256 => bool) public streamNonCancellable;
    mapping(address => mapping(uint256 => bool)) private _walletIndexed;

    modifier nonReentrant() {
        if (_lock != 1) revert ReentrantCall();
        _lock = 2;
        _;
        _lock = 1;
    }

    function version() external pure returns (uint8) {
        return 3;
    }

    function createStream(address recipient, uint64 duration) external payable nonReentrant returns (uint256 streamId) {
        return _createStream(recipient, uint64(block.timestamp), duration, msg.value, "", false);
    }

    function createNamedStream(address recipient, uint64 duration, string calldata label) external payable nonReentrant returns (uint256 streamId) {
        return _createStream(recipient, uint64(block.timestamp), duration, msg.value, label, false);
    }

    /// @notice Create a stream with optional future start time (0 = start immediately) and optional non-cancellable lock.
    function createScheduledStream(
        address recipient,
        uint64 startTime,
        uint64 duration,
        string calldata label,
        bool nonCancellable
    ) external payable nonReentrant returns (uint256 streamId) {
        uint64 resolvedStart = startTime == 0 ? uint64(block.timestamp) : startTime;
        if (resolvedStart < block.timestamp || resolvedStart > block.timestamp + MAX_START_DELAY) {
            revert InvalidStartTime();
        }
        return _createStream(recipient, resolvedStart, duration, msg.value, label, nonCancellable);
    }

    function createStreams(Payout[] calldata items) external payable nonReentrant returns (uint256[] memory ids) {
        if (items.length == 0 || items.length > MAX_BATCH) revert InvalidBatch();
        ids = new uint256[](items.length);
        uint256 total;
        uint64 nowTime = uint64(block.timestamp);
        for (uint256 i; i < items.length; i++) {
            Payout calldata item = items[i];
            total += item.amount;
            ids[i] = _createStream(item.recipient, nowTime, item.duration, item.amount, item.label, false);
        }
        if (total != msg.value) revert DepositMismatch();
    }

    function _createStream(
        address recipient,
        uint64 startTime,
        uint64 duration,
        uint256 amount,
        string memory label,
        bool nonCancellable
    ) private returns (uint256 streamId) {
        if (recipient == address(0)) revert InvalidRecipient();
        if (amount == 0) revert InvalidDeposit();
        if (bytes(label).length > 80) revert InvalidLabel();
        if (duration < MIN_DURATION || duration > MAX_DURATION || startTime > type(uint64).max - duration) {
            revert InvalidDuration();
        }
        streamId = _nextId++;
        uint64 endTime = startTime + duration;
        _streams[streamId] = Stream(msg.sender, recipient, amount, 0, 0, startTime, endTime, 0);
        if (bytes(label).length != 0) streamLabel[streamId] = label;
        if (nonCancellable) streamNonCancellable[streamId] = true;
        _indexWallet(msg.sender, streamId);
        _indexWallet(recipient, streamId);
        emit StreamCreated(streamId, msg.sender, recipient, amount, startTime, endTime);
    }

    function _indexWallet(address wallet, uint256 streamId) private {
        if (!_walletIndexed[wallet][streamId]) {
            _walletIndexed[wallet][streamId] = true;
            _walletStreams[wallet].push(streamId);
        }
    }

    function getStream(uint256 streamId) external view returns (Stream memory) {
        return _stream(streamId);
    }

    function _stream(uint256 streamId) private view returns (Stream storage data) {
        data = _streams[streamId];
        if (data.sender == address(0)) revert StreamNotFound();
    }

    function balances(uint256 streamId) external view returns (uint256 unlocked, uint256 available, uint256 scheduled) {
        Stream storage data = _stream(streamId);
        unlocked = _unlocked(data);
        available = unlocked - data.withdrawn;
        scheduled = data.deposit - unlocked - data.refunded;
    }

    function _unlocked(Stream storage data) private view returns (uint256) {
        uint256 effectiveTime = data.cancelledAt == 0 ? block.timestamp : data.cancelledAt;
        if (effectiveTime >= data.endTime) return data.deposit;
        if (effectiveTime <= data.startTime) return 0;
        uint256 elapsed = effectiveTime - data.startTime;
        uint256 duration = data.endTime - data.startTime;
        // Equivalent to deposit * elapsed / duration without an overflowing product.
        // The first product is <= deposit; the second is < (365 days)^2.
        return (data.deposit / duration) * elapsed + ((data.deposit % duration) * elapsed) / duration;
    }

    function streamCount(address wallet) external view returns (uint256) {
        return _walletStreams[wallet].length;
    }

    function streamsFor(address wallet, uint256 cursor, uint256 limit) external view returns (uint256[] memory ids, uint256 nextCursor) {
        if (limit == 0 || limit > 100) revert InvalidPageLimit();
        uint256[] storage all = _walletStreams[wallet];
        if (cursor >= all.length) return (new uint256[](0), all.length);
        uint256 size = all.length - cursor;
        if (size > limit) size = limit;
        ids = new uint256[](size);
        for (uint256 i; i < size; i++) ids[i] = all[cursor + i];
        nextCursor = cursor + size;
    }

    function withdraw(uint256 streamId) external nonReentrant {
        Stream storage data = _stream(streamId);
        if (msg.sender != data.recipient) revert Unauthorized();
        uint256 amount = _unlocked(data) - data.withdrawn;
        if (amount == 0) revert NothingToWithdraw();
        data.withdrawn += amount;
        emit Withdrawal(streamId, data.recipient, amount);
        (bool sent,) = data.recipient.call{value: amount}("");
        if (!sent) revert TransferFailed();
    }

    /// @notice Claim all available QMS from up to 25 incoming streams in one atomic transaction.
    function withdrawMany(uint256[] calldata streamIds) external nonReentrant returns (uint256 total) {
        if (streamIds.length == 0 || streamIds.length > MAX_BATCH) revert InvalidBatch();
        for (uint256 i; i < streamIds.length; i++) {
            uint256 streamId = streamIds[i];
            Stream storage data = _stream(streamId);
            if (msg.sender != data.recipient) revert Unauthorized();
            uint256 amount = _unlocked(data) - data.withdrawn;
            if (amount == 0) revert NothingToWithdraw();
            data.withdrawn += amount;
            total += amount;
            emit Withdrawal(streamId, msg.sender, amount);
        }
        (bool sent,) = msg.sender.call{value: total}("");
        if (!sent) revert TransferFailed();
    }

    function cancel(uint256 streamId) external nonReentrant {
        Stream storage data = _stream(streamId);
        if (msg.sender != data.sender) revert Unauthorized();
        if (streamNonCancellable[streamId]) revert StreamNotCancellable();
        if (data.cancelledAt != 0 || block.timestamp >= data.endTime) revert StreamEnded();
        uint256 refund = data.deposit - _unlocked(data);
        data.cancelledAt = uint64(block.timestamp);
        data.refunded = refund;
        emit StreamCancelled(streamId, data.sender, refund, data.cancelledAt);
        (bool sent,) = data.sender.call{value: refund}("");
        if (!sent) revert TransferFailed();
    }

    /// @notice Rotate the recipient address of an unfinished stream (e.g., migrating to a hardware wallet or PQ account).
    function transferRecipient(uint256 streamId, address newRecipient) external nonReentrant {
        Stream storage data = _stream(streamId);
        if (msg.sender != data.recipient) revert Unauthorized();
        if (newRecipient == address(0) || newRecipient == data.recipient) revert InvalidRecipient();
        if (data.withdrawn + data.refunded >= data.deposit) revert StreamEnded();
        address previous = data.recipient;
        data.recipient = newRecipient;
        _indexWallet(newRecipient, streamId);
        emit RecipientTransferred(streamId, previous, newRecipient);
    }
}
