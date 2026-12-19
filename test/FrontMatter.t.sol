// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {FrontMatter} from "../src/FrontMatter.sol";

/// @dev The one cheatcode these tests use. The project vendors no forge-std.
interface Vm {
    function expectRevert(bytes calldata revertData) external;
}

/// @dev External entry points, so reverts can be observed from the test contract.
contract FrontMatterHarness {
    function bodyOffset(bytes calldata text) external pure returns (uint256) {
        return FrontMatter.bodyOffset(text);
    }

    function strip(bytes calldata text) external pure returns (bytes memory) {
        return FrontMatter.strip(text);
    }

    function verifiedBody(bytes calldata original, bytes32 expectedSha256) external pure returns (bytes memory) {
        return FrontMatter.verifiedBody(original, expectedSha256);
    }
}

/// @notice Vectors and properties for the README front matter rule.
/// @dev    `src/ui/frontMatter.test.ts` reads every `_vector(hex"...", n);` line of this file and
///         runs the TypeScript implementation on it, so the browser and this reference cannot drift.
///         Keep one vector per line in exactly that form.
contract FrontMatterTest {
    Vm private constant VM = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    FrontMatterHarness private harness;

    function setUp() public {
        harness = new FrontMatterHarness();
    }

    // ---- shared vectors ---------------------------------------------------------------------

    function test_Vectors_BlockIsStripped() public view {
        _vector(hex"2d2d2d0a6c6963656e73653a206d69740a746167733a0a2d20676775660a2d2d2d0a23205469746c650a", 34); // LF block
        _vector(hex"2d2d2d0d0a6c6963656e73653a206d69740d0a2d2d2d0d0a23205469746c650d0a", 24); // CRLF block
        _vector(hex"2d2d2d20090a613a20310a2d2d2d20200a626f6479", 17); // spaces and tabs after both fences
        _vector(hex"2d2d2d0a2d2d2d0a626f6479", 8); // empty block
        _vector(hex"2d2d2d0a613a20310a2d2d2d", 12); // closing fence at end of text
        _vector(hex"2d2d2d0d0a613a20310d0a2d2d2d0d", 15); // closing CRLF fence cut at CR
        _vector(hex"efbbbf2d2d2d0a613a20310a2d2d2d0a626f6479", 16); // byte-order mark first
        _vector(hex"2d2d2d0a613a20310a2d2d2d0a696e74726f0a2d2d2d0a6d6f72650a", 13); // only the first block goes
        _vector(hex"2d2d2d0a7469746c653a204d6f64c3a86c6520e6a8a1e59e8b0a2d2d2d0a2320c39c6ec3af0a", 30); // non-ASCII metadata and body
    }

    function test_Vectors_TextIsLeftUnchanged() public view {
        _vector(hex"", 0); // empty text
        _vector(hex"23205469746c650a0a2d2d2d0a6e6f743a2066726f6e740a2d2d2d0a", 0); // fence not at the start
        _vector(hex"2d2d2d0a6c6963656e73653a206d69740a23206e6576657220636c6f7365640a", 0); // unterminated block
        _vector(hex"0a2d2d2d0a613a20310a2d2d2d0a626f6479", 0); // blank line before the fence
        _vector(hex"202d2d2d0a613a20310a2d2d2d0a626f6479", 0); // indented opening fence
        _vector(hex"2d2d2d2d0a613a20310a2d2d2d2d0a626f6479", 0); // four dashes
        _vector(hex"2d2d2d79616d6c0a613a20310a2d2d2d0a626f6479", 0); // text after the opening fence
        _vector(hex"2d2d2d", 0); // a lone fence without newline
        _vector(hex"2d2d2d0a", 0); // a lone fence line
        _vector(hex"2d2d2d0a613a20310a2d2d2d20780a626f6479", 0); // text after the closing fence
        _vector(hex"2d2d2d0a613a20310a202d2d2d0a626f6479", 0); // indented closing fence
        _vector(hex"efbbbf23205469746c650a", 0); // byte-order mark without a block
    }

    // ---- digest is checked on the original bytes ---------------------------------------------

    function test_VerifiedBody_ReturnsBodyForDigestOfOriginal() public view {
        bytes memory original = bytes("---\nlicense: mit\n---\n# Title\n");
        bytes memory body = harness.verifiedBody(original, sha256(original));
        _assertEq(body, bytes("# Title\n"), "body after verification");
    }

    function test_VerifiedBody_RevertsForDigestOfStrippedBody() public {
        bytes memory original = bytes("---\nlicense: mit\n---\n# Title\n");
        bytes32 strippedDigest = sha256(bytes("# Title\n"));
        bytes32 originalDigest = sha256(original);
        VM.expectRevert(
            abi.encodeWithSelector(FrontMatter.ReadmeDigestMismatch.selector, strippedDigest, originalDigest)
        );
        harness.verifiedBody(original, strippedDigest);
    }

    function test_VerifiedBody_RevertsWhenFrontMatterWasTamperedWith() public {
        bytes memory published = bytes("---\nlicense: mit\n---\n# Title\n");
        bytes memory served = bytes("---\nlicense: apache-2.0\n---\n# Title\n");
        // Same visible body, different metadata: the digest still has to fail.
        _assertEq(harness.strip(published), harness.strip(served), "same visible body");
        bytes32 publishedDigest = sha256(published);
        bytes32 servedDigest = sha256(served);
        VM.expectRevert(
            abi.encodeWithSelector(FrontMatter.ReadmeDigestMismatch.selector, publishedDigest, servedDigest)
        );
        harness.verifiedBody(served, publishedDigest);
    }

    function test_VerifiedBody_RevertsForZeroDigest() public {
        bytes memory original = bytes("# Title\n");
        VM.expectRevert(abi.encodeWithSelector(FrontMatter.ReadmeDigestMismatch.selector, bytes32(0), sha256(original)));
        harness.verifiedBody(original, bytes32(0));
    }

    function test_VerifiedBody_WithoutFrontMatterReturnsWholeText() public view {
        bytes memory original = bytes("# Title\n\n---\n\nA thematic break is not front matter.\n");
        _assertEq(harness.verifiedBody(original, sha256(original)), original, "unchanged text");
    }

    // ---- properties --------------------------------------------------------------------------

    /// A well-formed block is removed exactly, whatever the metadata line and the body contain.
    function testFuzz_WellFormedBlockIsRemovedExactly(bytes memory yaml, bytes memory body) public view {
        for (uint256 i = 0; i < yaml.length; ++i) {
            if (yaml[i] == 0x0A) yaml[i] = 0x20;
        }
        // The "k:" prefix keeps the metadata line from being a closing fence itself.
        bytes memory text = bytes.concat("---\nk:", yaml, "\n---\n", body);
        require(harness.bodyOffset(text) == yaml.length + 11, "offset of a well-formed block");
        _assertEq(harness.strip(text), body, "stripped body");
        _assertEq(harness.verifiedBody(text, sha256(text)), body, "verified body");
    }

    /// The digest of anything but the original bytes is refused.
    function testFuzz_DigestOfOtherBytesIsRefused(bytes memory original, bytes memory other) public {
        bytes32 expected = sha256(other);
        bytes32 actual = sha256(original);
        if (expected == actual) return;
        VM.expectRevert(abi.encodeWithSelector(FrontMatter.ReadmeDigestMismatch.selector, expected, actual));
        harness.verifiedBody(original, expected);
    }

    /// Text that does not open with a fence is never shortened.
    function testFuzz_TextWithoutOpeningFenceIsUnchanged(bytes memory text) public view {
        if (text.length > 0 && (text[0] == 0x2D || text[0] == 0xEF)) text[0] = 0x23;
        require(harness.bodyOffset(text) == 0, "no opening fence, no offset");
        _assertEq(harness.strip(text), text, "unchanged text");
    }

    /// The body always starts on a line boundary inside the text, and stripping keeps its tail.
    function testFuzz_OffsetIsALineBoundary(bytes memory tail) public view {
        bytes memory text = bytes.concat("---\n", tail);
        uint256 offset = harness.bodyOffset(text);
        require(offset <= text.length, "offset within the text");
        if (offset != 0) {
            require(offset >= 7, "a block is at least two fences");
            require(offset == text.length || text[offset - 1] == 0x0A, "offset follows a newline");
        }
        require(harness.strip(text).length == text.length - offset, "stripped length");
    }

    // ---- helpers -----------------------------------------------------------------------------

    function _vector(bytes memory text, uint256 expectedOffset) private view {
        require(harness.bodyOffset(text) == expectedOffset, "vector: body offset");
        bytes memory body = harness.strip(text);
        require(body.length == text.length - expectedOffset, "vector: body length");
        for (uint256 i = 0; i < body.length; ++i) {
            require(body[i] == text[expectedOffset + i], "vector: body bytes");
        }
        _assertEq(harness.verifiedBody(text, sha256(text)), body, "vector: verified body");
    }

    function _assertEq(bytes memory a, bytes memory b, string memory what) private pure {
        require(a.length == b.length && keccak256(a) == keccak256(b), what);
    }
}
