
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

contract ResourceToken is ERC721 {

    enum Rarity {
        Common,
        Uncommon,
        Rare,
        Epic,
        Legendary
    }

    struct Resource {
        Rarity rarity;
        uint256 createdAt;
    }

    uint256 nextTokenId = 1;

    mapping(uint256 => Resource) resources;

    mapping(Rarity => uint256) public raritySupply;
uint256 public constant MAX_RESOURCES_PER_USER = 4;

mapping(address => uint256) public resourceCount;

    constructor() ERC721("ResourceToken", "RSC") {}

    function maxSupply(Rarity rarity) public pure returns (uint256) {
        if (rarity == Rarity.Common) return 0;
        if (rarity == Rarity.Uncommon) return 100;
        if (rarity == Rarity.Rare) return 30;
        if (rarity == Rarity.Epic) return 10;
        if (rarity == Rarity.Legendary) return 1;

        revert("Invalid rarity");
    }

    function mintCommon() external {
        _mintResource(msg.sender, Rarity.Common);
    }
    function fuse(
    uint256 tokenId1,
    uint256 tokenId2,
    uint256 tokenId3
) external {
    // The caller must own all three resources
    require(ownerOf(tokenId1) == msg.sender, "Not the owner");
    require(ownerOf(tokenId2) == msg.sender, "Not the owner");
    require(ownerOf(tokenId3) == msg.sender, "Not the owner");

    // All three resources must have the same rarity
    Rarity rarity = resources[tokenId1].rarity;

    require(
        resources[tokenId2].rarity == rarity &&
        resources[tokenId3].rarity == rarity,
        "Resources must have the same rarity"
    );

    // Legendary resources cannot be fused further
    require(rarity != Rarity.Legendary, "Already maximum rarity");

    // Burn the three original resources
    _burnResource(tokenId1);
    _burnResource(tokenId2);
    _burnResource(tokenId3);

    // Create one resource of the next rarity
    _mintResource(msg.sender, Rarity(uint8(rarity) + 1));
}

    function _mintResource(address recipient, Rarity rarity) internal {
        uint256 limit = maxSupply(rarity);

        require(
            limit == 0 || raritySupply[rarity] < limit,
            "Maximum supply reached"
        );

        uint256 tokenId = nextTokenId;
        nextTokenId++;

        resources[tokenId] = Resource({
            rarity: rarity,
            createdAt: block.timestamp
        });

        raritySupply[rarity]++;

        _mint(recipient, tokenId);
    }
        function _burnResource(uint256 tokenId) internal {
        // Remember the rarity before burning the resource
        Rarity rarity = resources[tokenId].rarity;

        // Burn the NFT
        _burn(tokenId);

        // Update the active supply of this rarity
        raritySupply[rarity]--;

        // Remove the stored resource data
        delete resources[tokenId];
    }
    function _update(
    address to,
    uint256 tokenId,
    address auth
) internal override returns (address) {

    address from = super._update(to, tokenId, auth);

    // Check the recipient's possession limit
    if (to != address(0) && to != from) {
        require(
            resourceCount[to] < MAX_RESOURCES_PER_USER,
            "Maximum possession limit reached"
        );
    }

    // Decrease the previous owner's count
    if (from != address(0) && from != to) {
        resourceCount[from]--;
    }

    // Increase the new owner's count
    if (to != address(0) && to != from) {
        resourceCount[to]++;
    }

    return from;
}
}
