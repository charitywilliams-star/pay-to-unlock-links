// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract GatePayments is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Listing {
        address creator;
        uint256 price;
        bool active;
    }

    IERC20 public immutable usdc;
    mapping(bytes32 listingId => Listing listing) public listings;
    mapping(bytes32 listingId => mapping(address buyer => bool purchased)) public purchases;

    error ZeroAddress();
    error ZeroListingId();
    error InvalidAmount();
    error ListingAlreadyExists();
    error ListingNotFound();
    error UnauthorizedCreator();
    error AlreadyPurchased();

    event ListingRegistered(bytes32 indexed listingId, address indexed creator, uint256 price);
    event ListingPriceUpdated(bytes32 indexed listingId, uint256 price);
    event ListingStatusUpdated(bytes32 indexed listingId, bool active);
    event PurchaseCompleted(
        bytes32 indexed purchaseId,
        bytes32 indexed listingId,
        address indexed buyer,
        address creator,
        address token,
        uint256 amount,
        uint64 timestamp
    );

    constructor(IERC20Metadata token) Ownable(msg.sender) {
        if (address(token) == address(0) || address(token).code.length == 0) revert ZeroAddress();
        if (token.decimals() != 6) revert InvalidAmount();
        usdc = IERC20(address(token));
    }

    function registerListing(bytes32 listingId, uint256 price) external whenNotPaused {
        if (listingId == bytes32(0)) revert ZeroListingId();
        if (price == 0) revert InvalidAmount();
        if (listings[listingId].creator != address(0)) revert ListingAlreadyExists();
        listings[listingId] = Listing({creator: msg.sender, price: price, active: true});
        emit ListingRegistered(listingId, msg.sender, price);
    }

    function updateListingPrice(bytes32 listingId, uint256 price) external {
        Listing storage listing = listings[listingId];
        if (listing.creator == address(0)) revert ListingNotFound();
        if (listing.creator != msg.sender) revert UnauthorizedCreator();
        if (price == 0) revert InvalidAmount();
        listing.price = price;
        emit ListingPriceUpdated(listingId, price);
    }

    function setListingActive(bytes32 listingId, bool active) external {
        Listing storage listing = listings[listingId];
        if (listing.creator == address(0)) revert ListingNotFound();
        if (listing.creator != msg.sender) revert UnauthorizedCreator();
        listing.active = active;
        emit ListingStatusUpdated(listingId, active);
    }

    function purchase(bytes32 listingId) external whenNotPaused nonReentrant {
        Listing memory listing = listings[listingId];
        if (listing.creator == address(0)) revert ListingNotFound();
        if (!listing.active) revert ListingNotFound();
        if (purchases[listingId][msg.sender]) revert AlreadyPurchased();

        purchases[listingId][msg.sender] = true;
        usdc.safeTransferFrom(msg.sender, listing.creator, listing.price);

        bytes32 purchaseId = keccak256(abi.encode(block.chainid, address(this), listingId, msg.sender));
        emit PurchaseCompleted(
            purchaseId,
            listingId,
            msg.sender,
            listing.creator,
            address(usdc),
            listing.price,
            uint64(block.timestamp)
        );
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}