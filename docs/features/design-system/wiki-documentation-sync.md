# Find and verify the published wiki / 搵同驗證已發佈 Wiki

The [complete wiki snapshot](../../wiki/published/README.md) brings each
published wiki article into the documentation. Open the index to find the
source articles and their corresponding rendered guides. The expanded
[wiki category](../../wiki/README.md) remains available alongside the snapshot.

[完整 Wiki 快照](../../wiki/published/README.md)將每篇已發佈嘅 Wiki 文章放入文件。
開索引就搵到來源文章同對應指南。[Wiki 分類](../../wiki/README.md)亦保留擴充指南。

## Check the revision / 檢查版本

The snapshot index names the hosted wiki revision. Its
[source inventory](../../wiki/published/source-inventory.json) lists every
original file and its corresponding documentation path, with SHA-256 hashes
for both. Some links are adapted to keep navigation inside the documentation,
so their mirrored Markdown can have a different hash.

快照索引列明網上 Wiki 版本。[來源清單](../../wiki/published/source-inventory.json)
記低每份原稿、文件路徑，仲有兩邊嘅 SHA-256。部分連結會調整成文件內部導覽，
所以鏡像 Markdown 嘅雜湊值可以唔同。

## If content differs / 內容有出入時

Compare the snapshot revision with the hosted wiki. Each changes on its own
publish step, so a newer wiki revision can appear before its documentation
mirror. Follow the hosted [source wiki](https://github.com/Ding-Ding-Projects/desktop-material/wiki)
for a source cross-check. The documentation copy contains the complete
articles as of the revision it identifies.

比較快照同網上 Wiki 版本。兩邊各自發佈，所以新版 Wiki 有機會早過文件鏡像上線。
可以去[原始 Wiki](https://github.com/Ding-Ding-Projects/desktop-material/wiki)交叉核對；
文件版本收錄索引所列版本嘅完整文章。

## Verification and publishing / 驗證同發佈

The [documentation build](../../technical/documentation-site-build.md)
checks the committed article inventory, mirror hashes, rendered article
bodies, and index links before upload. A verification run can also compare
each source file against an explicit local wiki checkout. A mirror refresh
only publishes the reviewed wiki content. Keep credentials and private drafts
out of both sources.

[文件建置](../../technical/documentation-site-build.md)上載前會檢查受追蹤嘅文章清單、
鏡像雜湊、輸出內文同索引連結。驗證亦可以用指定嘅本機 Wiki checkout 核對每份原稿。
鏡像更新只發佈已審閱嘅 Wiki 內容，憑證同私人草稿唔應該放入任何一邊。

## Suggested articles / 建議閱讀

- [Find the right feature guide / 搵啱功能指南](documentation-reading-paths.md)
- [Read the documentation PDF / 閱讀 PDF 文件](documentation-pdf-edition.md)
