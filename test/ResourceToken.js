
const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ResourceToken", function () {
    let resourceToken;
  let owner;
let user1;
let user2;

   beforeEach(async function () {
       [owner, user1, user2] = await ethers.getSigners();

        const ResourceToken = await ethers.getContractFactory("ResourceToken");
        resourceToken = await ResourceToken.deploy();
        await resourceToken.waitForDeployment();

        for (let rarity = 0; rarity < 5; rarity++) {
            await resourceToken.setTemplate(rarity, `Animal ${rarity}`, "Animal", `QmHash${rarity}`);
        }
    });

    it("should mint a Common token to the caller", async function () {
        await resourceToken.connect(user1).mintCommon();

        expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
    });

    // NEW TEST 1
    it("should define the correct maximum supplies", async function () {
        expect(await resourceToken.maxSupply(0)).to.equal(0);
        expect(await resourceToken.maxSupply(1)).to.equal(100);
        expect(await resourceToken.maxSupply(2)).to.equal(30);
        expect(await resourceToken.maxSupply(3)).to.equal(10);
        expect(await resourceToken.maxSupply(4)).to.equal(1);
    });

    // NEW TEST 2
    it("should track the number of Common tokens", async function () {
        await resourceToken.connect(user1).mintCommon();

        expect(await resourceToken.raritySupply(0)).to.equal(1);
    });

    it("should allow a user to own exactly 4 resources", async function () {
        for (let i = 0; i < 4; i++) {
            await resourceToken.connect(user1).mintCommon();
        }

        expect(await resourceToken.resourceCount(user1.address)).to.equal(4);
    });

    it("should reject minting a fifth resource", async function () {
        for (let i = 0; i < 4; i++) {
            await resourceToken.connect(user1).mintCommon();
        }

        await expect(
            resourceToken.connect(user1).mintCommon()
        ).to.be.revertedWith("Maximum possession limit reached");
    });

    it("should update possession counts after a transfer", async function () {
        await resourceToken.connect(user1).mintCommon();

        await resourceToken.connect(user1).transferFrom(
            user1.address,
            owner.address,
            1
        );

        expect(await resourceToken.resourceCount(user1.address)).to.equal(0);
        expect(await resourceToken.resourceCount(owner.address)).to.equal(1);
    });
it("should reject transfers to a wallet already holding 4 resources", async function () {
    // Owner receives 4 resources
    for (let i = 0; i < 4; i++) {
        await resourceToken.connect(owner).mintCommon();
    }

    // User1 receives one resource
    await resourceToken.connect(user1).mintCommon();

    // User1 tries to transfer it to the full wallet
    await expect(
        resourceToken.connect(user1).transferFrom(
            user1.address,
            owner.address,
            5
        )
    ).to.be.revertedWith("Maximum possession limit reached");

    expect(await resourceToken.resourceCount(owner.address)).to.equal(4);
    expect(await resourceToken.resourceCount(user1.address)).to.equal(1);
});
it("should fuse 3 Common resources into 1 Uncommon resource", async function () {
    // Mint 3 Common resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Fuse them
    await resourceToken.connect(user1).fuse(1, 2, 3);

    // The original resources should no longer exist
    await expect(resourceToken.ownerOf(1)).to.be.reverted;
    await expect(resourceToken.ownerOf(2)).to.be.reverted;
    await expect(resourceToken.ownerOf(3)).to.be.reverted;

    // The new Uncommon resource should belong to user1
    expect(await resourceToken.ownerOf(4)).to.equal(user1.address);

    // Supply counters should be updated
    expect(await resourceToken.raritySupply(0)).to.equal(0); // Common
    expect(await resourceToken.raritySupply(1)).to.equal(1); // Uncommon

    // User1 should now own only 1 resource
    expect(await resourceToken.resourceCount(user1.address)).to.equal(1);
});

it("should preserve the ownership histories of all three resources after fusion", async function () {
    // Mint three Common resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Give each resource an ownership history:
    // User1 -> User2 -> User1

    for (let tokenId = 1; tokenId <= 3; tokenId++) {

        // User1 transfers the resource to User2
        await resourceToken.connect(user1).transferFrom(
            user1.address,
            user2.address,
            tokenId
        );

        // Wait for the 10-minute acquisition lock
        await ethers.provider.send("evm_increaseTime", [600]);
        await ethers.provider.send("evm_mine", []);

        // User2 transfers it back to User1
        await resourceToken.connect(user2).transferFrom(
            user2.address,
            user1.address,
            tokenId
        );
    }

    // Fuse all three resources
    await resourceToken.connect(user1).fuse(1, 2, 3);

    // The new Uncommon resource should be token 4
    const newResource = await resourceToken.getResource(4);

    // Each original resource had two previous owners recorded
    const expectedHistory = [
        user1.address,
        user2.address,
        user1.address,
        user2.address,
        user1.address,
        user2.address
    ];

    expect(newResource.previousOwners).to.deep.equal(expectedHistory);

    expect(await resourceToken.ownerOf(4)).to.equal(user1.address);
});

it("should reject fusion if the caller does not own the resources", async function () {
    // User1 receives 3 Common resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Owner tries to fuse User1's resources
    await expect(
        resourceToken.connect(owner).fuse(1, 2, 3)
    ).to.be.revertedWith("Not the owner");

    // Original resources must remain intact
    expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(2)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(3)).to.equal(user1.address);
});
it("should reject fusion of resources with different rarities", async function () {
    // Create 3 Common resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Fuse them into 1 Uncommon resource (token 4)
    await resourceToken.connect(user1).fuse(1, 2, 3);

    // Create 2 additional Common resources (tokens 5 and 6)
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // Try to fuse 1 Uncommon with 2 Commons
    await expect(
        resourceToken.connect(user1).fuse(4, 5, 6)
    ).to.be.revertedWith("Resources must have the same rarity");

    // All 3 resources must remain intact
    expect(await resourceToken.ownerOf(4)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(5)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(6)).to.equal(user1.address);
});
it("should fuse 3 Uncommon resources into 1 Rare resource", async function () {

    // User1 creates the first Uncommon resource
    for (let i = 0; i < 3; i++) {
        await resourceToken.connect(user1).mintCommon();
    }
    await resourceToken.connect(user1).fuse(1, 2, 3);

    // User1 creates the second Uncommon resource
    for (let i = 0; i < 3; i++) {
        await resourceToken.connect(user1).mintCommon();
    }
    await resourceToken.connect(user1).fuse(5, 6, 7);

    // User2 creates the third Uncommon resource
    for (let i = 0; i < 3; i++) {
        await resourceToken.connect(user2).mintCommon();
    }
    await resourceToken.connect(user2).fuse(9, 10, 11);

    // User2 transfers the Uncommon resource to User1
    await resourceToken.connect(user2).transferFrom(
        user2.address,
        user1.address,
        12
    );

    // User1 now fuses all 3 Uncommon resources
    await resourceToken.connect(user1).fuse(4, 8, 12);

    // The Rare resource should be token 13
    expect(await resourceToken.ownerOf(13)).to.equal(user1.address);

    // Check rarity supplies
    expect(await resourceToken.raritySupply(0)).to.equal(0);
    expect(await resourceToken.raritySupply(1)).to.equal(0);
    expect(await resourceToken.raritySupply(2)).to.equal(1);

    // User1 should own exactly 1 resource
    expect(await resourceToken.resourceCount(user1.address)).to.equal(1);

    // User2 should own no resources
    expect(await resourceToken.resourceCount(user2.address)).to.equal(0);
});


it("should enforce the Uncommon supply limit", async function () {

    const signers = await ethers.getSigners();

    // Create 100 Uncommon resources using 100 different wallets
    for (let i = 0; i < 100; i++) {
        const user = signers[i + 1];
        const firstToken = i * 4 + 1;

        await resourceToken.connect(user).mintCommon();
        await resourceToken.connect(user).mintCommon();
        await resourceToken.connect(user).mintCommon();

        await resourceToken.connect(user).fuse(
            firstToken,
            firstToken + 1,
            firstToken + 2
        );
    }

    // Confirm that the Uncommon supply is at its limit
    expect(await resourceToken.raritySupply(1)).to.equal(100);

    // The 101st wallet creates three Common resources
    const extraUser = signers[101];

    await resourceToken.connect(extraUser).mintCommon();
    await resourceToken.connect(extraUser).mintCommon();
    await resourceToken.connect(extraUser).mintCommon();

    // Fusion must fail because Uncommon supply is full
    await expect(
        resourceToken.connect(extraUser).fuse(401, 402, 403)
    ).to.be.revertedWith("Maximum supply reached");

    // The failed fusion must not destroy the three Common resources
    expect(await resourceToken.ownerOf(401)).to.equal(extraUser.address);
    expect(await resourceToken.ownerOf(402)).to.equal(extraUser.address);
    expect(await resourceToken.ownerOf(403)).to.equal(extraUser.address);

    // Supply must remain unchanged
    expect(await resourceToken.raritySupply(1)).to.equal(100);
});
it("should free Uncommon supply capacity when resources are burned", async function () {
    const signers = await ethers.getSigners();

    // Create 100 Uncommon resources using 100 different wallets
    for (let i = 1; i <= 100; i++) {
        const user = signers[i];

        // Each user mints 3 Common resources
        await resourceToken.connect(user).mintCommon();
        await resourceToken.connect(user).mintCommon();
        await resourceToken.connect(user).mintCommon();

        // Fuse the 3 Common resources into 1 Uncommon
        const firstTokenId = (i - 1) * 4 + 1;

        await resourceToken.connect(user).fuse(
            firstTokenId,
            firstTokenId + 1,
            firstTokenId + 2
        );
    }

    // Confirm that the Uncommon supply has reached its limit
    expect(await resourceToken.raritySupply(1)).to.equal(100);

    // Transfer 3 Uncommon resources to the contract deployer
    await resourceToken.connect(signers[1]).transferFrom(
        signers[1].address,
        owner.address,
        4
    );

    await resourceToken.connect(signers[2]).transferFrom(
        signers[2].address,
        owner.address,
        8
    );

    await resourceToken.connect(signers[3]).transferFrom(
        signers[3].address,
        owner.address,
        12
    );

    // Fuse the 3 Uncommon resources into 1 Rare resource
    // This burns the 3 Uncommon resources
    await resourceToken.connect(owner).fuse(4, 8, 12);

    // Uncommon supply should decrease from 100 to 97
    expect(await resourceToken.raritySupply(1)).to.equal(97);

    // A new user creates another Uncommon resource
    const newUser = signers[101];

    await resourceToken.connect(newUser).mintCommon();
    await resourceToken.connect(newUser).mintCommon();
    await resourceToken.connect(newUser).mintCommon();

   await resourceToken.connect(newUser).fuse(402, 403, 404);

    // The freed supply capacity can now be used
    expect(await resourceToken.raritySupply(1)).to.equal(98);
});
it("should reject fusion when the same token is used more than once", async function () {
    await resourceToken.connect(user1).mintCommon();

    await expect(
        resourceToken.connect(user1).fuse(1, 1, 1)
    ).to.be.reverted;
});
it("should allow two users to exchange resources", async function () {
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user2).mintCommon();

    // User 2 authorizes User 1 to exchange token 2
    await resourceToken.connect(user1).proposeSwap(1, 2);
    await resourceToken.connect(user2).acceptSwap(1, 2);

    expect(await resourceToken.ownerOf(1)).to.equal(user2.address);
    expect(await resourceToken.ownerOf(2)).to.equal(user1.address);

    expect(await resourceToken.resourceCount(user1.address)).to.equal(1);
    expect(await resourceToken.resourceCount(user2.address)).to.equal(1);

    expect(await resourceToken.unlockTime(1)).to.be.greaterThan(0);
    expect(await resourceToken.unlockTime(2)).to.be.greaterThan(0);
});
it("should allow two users with 4 resources each to exchange", async function () {
    // User1 mints 4 resources
    for (let i = 0; i < 4; i++) {
        await resourceToken.connect(user1).mintCommon();
    }

    // User2 mints 4 resources
    for (let i = 0; i < 4; i++) {
        await resourceToken.connect(user2).mintCommon();
    }

    // User2 authorizes User1 to exchange token 5
    await resourceToken.connect(user1).proposeSwap(1, 5);
    await resourceToken.connect(user2).acceptSwap(1, 5);

    // Verify ownership has changed
    expect(await resourceToken.ownerOf(1)).to.equal(user2.address);
    expect(await resourceToken.ownerOf(5)).to.equal(user1.address);

    // Both users must still own exactly 4 resources
    expect(await resourceToken.resourceCount(user1.address)).to.equal(4);
    expect(await resourceToken.resourceCount(user2.address)).to.equal(4);
});
it("should not move anything until the other user accepts", async function () {
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user2).mintCommon();
    await resourceToken.connect(user1).proposeSwap(1, 2);

    expect(await resourceToken.ownerOf(2)).to.equal(user2.address);
    await expect(resourceToken.connect(owner).acceptSwap(1, 2)).to.be.revertedWith("Not the owner");
});
it("should reject approvals and transfers by a third party", async function () {
    await resourceToken.connect(user2).mintCommon();

    await expect(resourceToken.connect(user2).approve(user1.address, 1)).to.be.revertedWith("Approvals disabled");
    await expect(resourceToken.connect(user2).setApprovalForAll(user1.address, true)).to.be.revertedWith("Approvals disabled");
    await expect(resourceToken.connect(user1).transferFrom(user2.address, user1.address, 1)).to.be.reverted;
});
it("should reject a swap between different rarities", async function () {
    for (let i = 0; i < 3; i++) await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).fuse(1, 2, 3);
    await resourceToken.connect(user2).mintCommon();

    await expect(resourceToken.connect(user2).proposeSwap(5, 4)).to.be.revertedWith("Resources must have the same rarity");
});
it("should cancel an offer", async function () {
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user2).mintCommon();
    await resourceToken.connect(user1).proposeSwap(1, 2);
    await resourceToken.connect(user1).cancelSwap(1);

    await expect(resourceToken.connect(user2).acceptSwap(1, 2)).to.be.revertedWith("No such offer");
});
it("should enforce the 5-minute transaction cooldown", async function () {
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // First transfer: starts the cooldown
    await resourceToken.connect(user1).transferFrom(
        user1.address,
        user2.address,
        1
    );

    // Second transfer: should fail because less than 5 minutes passed
    await expect(
        resourceToken.connect(user1).transferFrom(
            user1.address,
            user2.address,
            2
        )
    ).to.be.revertedWith("Transaction cooldown active");

    // Token 2 must still belong to User 1
    expect(await resourceToken.ownerOf(2)).to.equal(user1.address);
});
it("should prevent an exchange when one user is still on cooldown", async function () {
    // User1 creates two resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // User2 creates one resource
    await resourceToken.connect(user2).mintCommon();

    // User1 makes a transfer, starting their cooldown
    await resourceToken.connect(user1).transferFrom(
        user1.address,
        owner.address,
        2
    );

    // User2 authorizes User1 to exchange token 3
    await resourceToken.connect(user1).proposeSwap(1, 3);

    // Exchange must fail because User1 is still on cooldown
    await expect(
        resourceToken.connect(user2).acceptSwap(1, 3)
    ).to.be.revertedWith("Transaction cooldown active");

    // Neither resource should have changed ownership
    expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(3)).to.equal(user2.address);
});
it("should prevent an exchange when the requested resource is still locked", async function () {
    // User1 creates two resources
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    // User1 transfers token 1 to User2
    await resourceToken.connect(user1).transferFrom(
        user1.address,
        user2.address,
        1
    );

    // Wait 5 minutes to clear User1's transaction cooldown
    // The 10-minute acquisition lock on token 1 remains active
    await ethers.provider.send("evm_increaseTime", [300]);
    await ethers.provider.send("evm_mine", []);

    // User2 authorizes User1 to exchange token 1
    await resourceToken.connect(user1).proposeSwap(2, 1);

    // User1 offers token 2 and requests token 1
    await expect(
        resourceToken.connect(user2).acceptSwap(2, 1)
    ).to.be.revertedWith("Resource is locked");

    // Both resources must retain their original ownership
    expect(await resourceToken.ownerOf(1)).to.equal(user2.address);
    expect(await resourceToken.ownerOf(2)).to.equal(user1.address);
});

it("should enforce the 10-minute acquisition lock", async function () {
    await resourceToken.connect(user1).mintCommon();

    // User 1 transfers token 1 to User 2
    await resourceToken.connect(user1).transferFrom(
        user1.address,
        user2.address,
        1
    );

    // User 2 tries to transfer it immediately
    await expect(
        resourceToken.connect(user2).transferFrom(
            user2.address,
            user1.address,
            1
        )
    ).to.be.revertedWith("Resource is locked");

    expect(await resourceToken.ownerOf(1)).to.equal(user2.address);
});
it("should allow another transaction after the 5-minute cooldown", async function () {
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user1).mintCommon();

    await resourceToken.connect(user1).transferFrom(
        user1.address,
        user2.address,
        1
    );

    // Advance blockchain time by 5 minutes
    await ethers.provider.send("evm_increaseTime", [300]);
    await ethers.provider.send("evm_mine", []);

    // User 1 can now transfer token 2
    await resourceToken.connect(user1).transferFrom(
        user1.address,
        user2.address,
        2
    );

    expect(await resourceToken.ownerOf(2)).to.equal(user2.address);
});
it("should allow a resource to be transferred after the 10-minute lock expires", async function () {
    await resourceToken.connect(user1).mintCommon();

    // User 1 transfers token 1 to User 2
    await resourceToken.connect(user1).transferFrom(
        user1.address,
        user2.address,
        1
    );

    // Advance blockchain time by 10 minutes
    await ethers.provider.send("evm_increaseTime", [600]);
    await ethers.provider.send("evm_mine", []);

    // User 2 can now transfer the resource back
    await resourceToken.connect(user2).transferFrom(
        user2.address,
        user1.address,
        1
    );

    expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
});
it("should revert the entire exchange if the second transfer fails", async function () {
    await resourceToken.connect(user1).mintCommon();
    await resourceToken.connect(user2).mintCommon();

    // User 2 authorizes User 1
    await resourceToken.connect(user1).proposeSwap(1, 2);

    // Give User 2 a recent transaction, starting their cooldown.
    // They transfer a separate token to the owner.
    await resourceToken.connect(user2).mintCommon();
    await resourceToken.connect(user2).transferFrom(
        user2.address,
        owner.address,
        3
    );

    // User 1's first transfer can pass, but User 2's return transfer
    // should fail because of their cooldown.
    await expect(
        resourceToken.connect(user2).acceptSwap(1, 2)
    ).to.be.revertedWith("Transaction cooldown active");

    // The entire exchange must have been reverted.
    expect(await resourceToken.ownerOf(1)).to.equal(user1.address);
    expect(await resourceToken.ownerOf(2)).to.equal(user2.address);
});
describe("Resource metadata", function () {

    it("should copy the template and fixed value at mint", async function () {
        await resourceToken.connect(user1).mintCommon();
        const resource = await resourceToken.getResource(1);

        expect(resource.name).to.equal("Animal 0");
        expect(resource.resourceType).to.equal("Animal");
        expect(resource.metadataHash).to.equal("QmHash0");
        expect(resource.value).to.equal(10);
    });
    it("should give a fused resource the next level metadata and value", async function () {
        for (let i = 0; i < 3; i++) await resourceToken.connect(user1).mintCommon();
        await resourceToken.connect(user1).fuse(1, 2, 3);
        const resource = await resourceToken.getResource(4);

        expect(resource.metadataHash).to.equal("QmHash1");
        expect(resource.value).to.equal(35);
    });
    it("should define a fixed value for each rarity", async function () {
        for (const [rarity, value] of [10, 35, 120, 400, 1500].entries()) {
            expect(await resourceToken.rarityValue(rarity)).to.equal(value);
        }
    });
    it("should only let the admin set templates", async function () {
        await expect(
            resourceToken.connect(user1).setTemplate(0, "x", "y", "QmFake")
        ).to.be.revertedWithCustomError(resourceToken, "OwnableUnauthorizedAccount");
    });
    it("should reject an empty hash", async function () {
        await expect(resourceToken.setTemplate(0, "x", "y", "")).to.be.revertedWith("Empty metadata hash");
    });
    it("should not change existing resources when a template changes", async function () {
        await resourceToken.connect(user1).mintCommon();
        await resourceToken.setTemplate(0, "New", "Animal", "QmNew");

        expect((await resourceToken.getResource(1)).metadataHash).to.equal("QmHash0");
    });
    it("should reject minting before the template is set", async function () {
        const empty = await (await ethers.getContractFactory("ResourceToken")).deploy();
        await expect(empty.mintCommon()).to.be.revertedWith("Template not set");
    });

it("should record previous owners and the last transfer date", async function () {
    await resourceToken.connect(user1).mintCommon();

    await resourceToken.connect(user1).transferFrom(
        user1.address,
        user2.address,
        1
    );

    const resource = await resourceToken.getResource(1);

    expect(resource.previousOwners).to.deep.equal([user1.address]);
    expect(resource.lastTransferAt).to.be.greaterThan(0);
   expect(await resourceToken.ownerOf(1)).to.equal(user2.address);
});
it("should return the IPFS URI for resource metadata", async function () {
    await resourceToken.connect(user1).mintCommon();

    expect(await resourceToken.tokenURI(1)).to.equal("ipfs://QmHash0");
});

}); 

}); 