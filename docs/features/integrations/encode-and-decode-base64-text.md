# Encode and decode Base64 text / 編碼同解碼 Base64 文字

## Convert local text / 轉換本機文字

In **Repository Tools → File converter**, open **Base64 text**. Paste UTF-8 text, choose Standard, URL-safe, or MIME, and review the output. MIME wraps at 76 characters. Use **Padding** for the required encoding style, **Swap** to change direction, and **Copy result** when the preview is valid.

去 **Repository Tools → File converter**，開 **Base64 text**。貼 UTF-8 文字，揀 Standard、URL-safe 或 MIME，再睇輸出。MIME 每行最多 76 字元。用 **Padding** 設定編碼尾碼、用 **Swap** 切換方向，結果有效先用 **Copy result**。

## Handle invalid input / 處理無效輸入

Strict decoding checks the alphabet, length, and padding. The error identifies an invalid character's offset when available. The text route is capped at 1,000,000 JavaScript string units. Use the file converter for files. Conversion stays local. Base64 represents bytes, and anyone with the encoded text can decode it, so keep confidential values out of shared clipboard or output.

嚴格解碼會檢查字元、長度同補位；遇到無效字元會盡量顯示位置。文字模式上限係 1,000,000 個 JavaScript 字串單位，檔案請用轉換器。Base64 喺本機轉換，任何取得結果嘅人都可以解碼，所以唔好經共用剪貼簿傳送私密值。

## Verification / 驗證

Use a disposable example to round-trip Unicode text, switch the variant, and inspect an invalid decode result. These steps describe the implementation. Packaged interaction and cross-surface parity need their own evidence.

用測試例子試 Unicode 來回轉換、切換格式同無效輸入。已打包版本互動同跨介面一致性要分別驗證。

## Suggested articles / 建議閱讀

- [Convert local files](local-file-converter.md)
- [Look up a feature offline](../design-system/offline-documentation-browser.md)
