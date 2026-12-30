
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract ResourceToken is ERC721, Ownable {

    enum Rarity {
        Common,
        Uncommon,
        Rare,
        Epic,
        Legendary
    }

  struct Resource {
    Rarity rarity;
    string name;
    string resourceType;
    uint256 value;
    string metadataHash;
    address[] previousOwners;
    uint256 createdAt;
    uint256 lastTransferAt;
}

    uint256 nextTokenId = 1;

    mapping(uint256 => Resource) resources;

    mapping(Rarity => uint256) public raritySupply;

    uint256 public constant MAX_RESOURCES_PER_USER = 4;

    mapping(address => uint256) public resourceCount;

    // Exchange restrictions
    uint256 public constant COOLDOWN_PERIOD = 5 minutes;
    uint256 public constant ACQUISITION_LOCK = 10 minutes;

    mapping(address => uint256) public lastTransactionAt;
    mapping(uint256 => uint256) public unlockTime;

    bool private isExchange;

    // Catalogue set by the admin, copied into each new resource
    struct Template {
        string name;
        string resourceType;
        string metadataHash;
    }

    mapping(Rarity => Template) public templates;

    constructor() ERC721("ResourceToken", "RSC") Ownable(msg.sender) {}

    // Only affects resources created afterwards
    function setTemplate(
        Rarity rarity,
        string calldata name,
        string calldata resourceType,
        string calldata metadataHash
    ) external onlyOwner {
        require(bytes(metadataHash).length > 0, "Empty metadata hash");
        templates[rarity] = Template(name, resourceType, metadataHash);
    }

    function rarityValue(Rarity rarity) public pure returns (uint256) {
        if (rarity == Rarity.Common) return 10;
        if (rarity == Rarity.Uncommon) return 35;
        if (rarity == Rarity.Rare) return 120;
        if (rarity == Rarity.Epic) return 400;
        return 1500;
    }

    function maxSupply(Rarity rarity) public pure returns (uint256) {
        if (rarity == Rarity.Common) return 0;
        if (rarity == Rarity.Uncommon) return 100;
        if (rarity == Rarity.Rare) return 30;
        if (rarity == Rarity.Epic) return 10;
        if (rarity == Rarity.Legendary) return 1;

        revert("Invalid rarity");
    }
    function getResource(uint256 tokenId) external view returns (Resource memory) {
    ownerOf(tokenId); // Reverts if the token does not exist
    return resources[tokenId];
}
function tokenURI(uint256 tokenId) public view override returns (string memory) {
    ownerOf(tokenId); // Verify that the NFT exists

    string memory metadataHash = resources[tokenId].metadataHash;

    if (bytes(metadataHash).length == 0) {
        return "";
    }

    return string.concat("ipfs://", metadataHash);
}

    function mintCommon() external {
        _mintResource(msg.sender, Rarity.Common);
    }

    struct SwapOffer {
        address proposer;
        uint256 requestedTokenId;
    }

    // offeredTokenId => offer
    mapping(uint256 => SwapOffer) public swapOffers;

    function proposeSwap(uint256 offeredTokenId, uint256 requestedTokenId) external {
        require(ownerOf(offeredTokenId) == msg.sender, "You do not own the offered resource");
        require(ownerOf(requestedTokenId) != msg.sender, "Cannot exchange with yourself");
        require(
            resources[offeredTokenId].rarity == resources[requestedTokenId].rarity,
            "Resources must have the same rarity"
        );
        swapOffers[offeredTokenId] = SwapOffer(msg.sender, requestedTokenId);
    }

    function cancelSwap(uint256 offeredTokenId) external {
        require(ownerOf(offeredTokenId) == msg.sender, "Not the owner");
        delete swapOffers[offeredTokenId];
    }

    // The caller states which token they give, so a changed offer cannot surprise them
    function acceptSwap(uint256 offeredTokenId, uint256 requestedTokenId) external {
        SwapOffer memory offer = swapOffers[offeredTokenId];
        require(
            offer.proposer != address(0) && offer.requestedTokenId == requestedTokenId,
            "No such offer"
        );
        require(ownerOf(requestedTokenId) == msg.sender, "Not the owner");

        isExchange = true;
        _transfer(offer.proposer, msg.sender, offeredTokenId);
        _transfer(msg.sender, offer.proposer, requestedTokenId);
        isExchange = false;
    }

    // Approvals are disabled: nobody can move another user's resource
    function approve(address, uint256) public pure override {
        revert("Approvals disabled");
    }

    function setApprovalForAll(address, bool) public pure override {
        revert("Approvals disabled");
    }

      function fuse(
    uint256 tokenId1,
    uint256 tokenId2,
    uint256 tokenId3
) external {
    require(ownerOf(tokenId1) == msg.sender, "Not the owner");
    require(ownerOf(tokenId2) == msg.sender, "Not the owner");
    require(ownerOf(tokenId3) == msg.sender, "Not the owner");

    Rarity rarity = resources[tokenId1].rarity;

    require(
        resources[tokenId2].rarity == rarity &&
        resources[tokenId3].rarity == rarity,
        "Resources must have the same rarity"
    );

    require(rarity != Rarity.Legendary, "Already maximum rarity");

    // Calculate the total size of the three ownership histories
    uint256 historyLength =
        resources[tokenId1].previousOwners.length +
        resources[tokenId2].previousOwners.length +
        resources[tokenId3].previousOwners.length;

    // Create a combined ownership history
    address[] memory combinedHistory = new address[](historyLength);

    uint256 index = 0;

    // Copy history from the first resource
    for (uint256 i = 0; i < resources[tokenId1].previousOwners.length; i++) {
        combinedHistory[index] = resources[tokenId1].previousOwners[i];
        index++;
    }

    // Copy history from the second resource
    for (uint256 i = 0; i < resources[tokenId2].previousOwners.length; i++) {
        combinedHistory[index] = resources[tokenId2].previousOwners[i];
        index++;
    }

    // Copy history from the third resource
    for (uint256 i = 0; i < resources[tokenId3].previousOwners.length; i++) {
        combinedHistory[index] = resources[tokenId3].previousOwners[i];
        index++;
    }

    // Burn the three original resources
    _burnResource(tokenId1);
    _burnResource(tokenId2);
    _burnResource(tokenId3);

    // Mint the new resource
    uint256 newTokenId = _mintResource(
        msg.sender,
        Rarity(uint8(rarity) + 1)
    );

    // Restore the combined ownership history
    resources[newTokenId].previousOwners = combinedHistory;
}

   function _mintResource(
    address recipient,
    Rarity rarity
) internal returns (uint256) {
        uint256 limit = maxSupply(rarity);

        require(
            limit == 0 || raritySupply[rarity] < limit,
            "Maximum supply reached"
        );

        Template storage template = templates[rarity];
        require(bytes(template.metadataHash).length > 0, "Template not set");

        uint256 tokenId = nextTokenId;
        nextTokenId++;

   resources[tokenId] = Resource({
    rarity: rarity,
    name: template.name,
    resourceType: template.resourceType,
    value: rarityValue(rarity),
    metadataHash: template.metadataHash,
    previousOwners: new address[](0),
    createdAt: block.timestamp,
    lastTransferAt: 0
});
        raritySupply[rarity]++;

        _mint(recipient, tokenId);

        return tokenId;
    }

    function _burnResource(uint256 tokenId) internal {
        Rarity rarity = resources[tokenId].rarity;

        _burn(tokenId);

        raritySupply[rarity]--;

        delete resources[tokenId];
    }

    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override returns (address) {

        address from = super._update(to, tokenId, auth);

        // Any move or burn cancels the pending offer for this token
        if (from != address(0)) delete swapOffers[tokenId];

        // Restrictions apply only to transfers between different users
        if (from != address(0) && to != address(0) && from != to) {

            require(
                block.timestamp >= unlockTime[tokenId],
                "Resource is locked"
            );

            require(
                block.timestamp >= lastTransactionAt[from] + COOLDOWN_PERIOD,
                "Transaction cooldown active"
            );

            lastTransactionAt[from] = block.timestamp;

            unlockTime[tokenId] = block.timestamp + ACQUISITION_LOCK;
            resources[tokenId].previousOwners.push(from);

resources[tokenId].lastTransferAt = block.timestamp;
        }

        // Enforce possession limit outside exchanges
        if (to != address(0) && to != from && !isExchange) {
            require(
                resourceCount[to] < MAX_RESOURCES_PER_USER,
                "Maximum possession limit reached"
            );
        }

        // Update possession counters
        if (from != address(0) && from != to) {
            resourceCount[from]--;
        }

        if (to != address(0) && to != from) {
            resourceCount[to]++;
        }

        return from;
    }
}
