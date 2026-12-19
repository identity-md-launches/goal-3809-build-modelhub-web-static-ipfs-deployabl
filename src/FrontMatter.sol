// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @title FrontMatter
/// @notice Byte-level reference for how modelhub-web treats a README: the manifest's SHA-256 is
///         checked on the original bytes, and only then is a leading YAML front matter block
///         (`---` ... `---`) removed for display. `src/ui/frontMatter.ts` implements the same rule
///         for the browser; both are checked against the vectors in `test/FrontMatter.t.sol`.
/// @dev    Not deployed and not called by the site. It holds no funds and has no owner or state.
///         A block is recognised only when the text starts (after one optional UTF-8 byte-order
///         mark) with a line that is exactly `---` plus optional spaces or tabs, ended by a newline,
///         and a later line is again exactly `---`. Lines end in LF or CRLF. Without a closing line
///         nothing is removed.
library FrontMatter {
    /// @notice The README bytes do not hash to the digest the manifest recorded for them.
    error ReadmeDigestMismatch(bytes32 expected, bytes32 actual);

    /// @notice Offset of the first body byte after the front matter block, or 0 when there is none.
    function bodyOffset(bytes memory text) internal pure returns (uint256) {
        uint256 len = text.length;
        uint256 pos = 0;
        if (len >= 3 && text[0] == 0xEF && text[1] == 0xBB && text[2] == 0xBF) pos = 3;

        uint256 newline = _lineEnd(text, pos);
        if (newline == len || !_isFence(text, pos, newline)) return 0;

        pos = newline + 1;
        while (pos < len) {
            newline = _lineEnd(text, pos);
            if (_isFence(text, pos, newline)) return newline == len ? len : newline + 1;
            if (newline == len) break;
            pos = newline + 1;
        }
        return 0;
    }

    /// @notice The text without its leading front matter block; a copy of the input when there is none.
    function strip(bytes memory text) internal pure returns (bytes memory body) {
        uint256 offset = bodyOffset(text);
        uint256 size = text.length - offset;
        body = new bytes(size);
        for (uint256 i = 0; i < size; ++i) {
            body[i] = text[offset + i];
        }
    }

    /// @notice Checks the digest on the original bytes, then returns the displayable body.
    /// @dev    Reverts with `ReadmeDigestMismatch` rather than returning unverified text. A digest of
    ///         the stripped body is a mismatch: integrity always covers the front matter too.
    function verifiedBody(bytes memory original, bytes32 expectedSha256) internal pure returns (bytes memory) {
        bytes32 actual = sha256(original);
        if (actual != expectedSha256) revert ReadmeDigestMismatch(expectedSha256, actual);
        return strip(original);
    }

    /// @dev Index of the next LF at or after `from`, or the text length when there is none.
    function _lineEnd(bytes memory text, uint256 from) private pure returns (uint256 i) {
        uint256 len = text.length;
        i = from;
        while (i < len && text[i] != 0x0A) {
            ++i;
        }
    }

    /// @dev True when text[start:end) is `---` plus optional spaces or tabs, ignoring one CR before the line end.
    function _isFence(bytes memory text, uint256 start, uint256 end) private pure returns (bool) {
        if (end > start && text[end - 1] == 0x0D) --end;
        if (end < start + 3) return false;
        if (text[start] != 0x2D || text[start + 1] != 0x2D || text[start + 2] != 0x2D) return false;
        for (uint256 i = start + 3; i < end; ++i) {
            if (text[i] != 0x20 && text[i] != 0x09) return false;
        }
        return true;
    }
}
