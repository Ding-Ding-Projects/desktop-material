# Rich editor distribution

TinyMCE Community 8.11.0 is distributed under GPL version 2 or any later version. Copyright (c) 2025 Ephox Corporation DBA Tiny Technologies, Inc. See the accompanying license.md, notices.txt, GPL-2.0.txt and GPL-3.0.txt. DOMPurify 3.4.17 is available under its upstream MPL-2.0 or Apache-2.0 grant.

tinymce-8.11.0-source.tar.gz and dompurify-3.4.17-source.tar.gz contain the upstream preferred forms for modification. The TinyMCE archive includes its original build scripts. The adjacent template.html and composer.js are the preferred source of the local document. prepare-rich-editor.mjs assembles the document from the exact published distribution. markdown-compose-field.tsx is the host adapter. These integration sources retain the Desktop Material MIT grant. The editor combination can be redistributed under applicable GPL terms with the notices and corresponding source. Other components retain their own notices.

The source license directory tracks verbatim copies of the Free
Software Foundation's [GPL version 2 text](https://www.gnu.org/licenses/old-licenses/gpl-2.0.txt)
and [GPL version 3 text](https://www.gnu.org/licenses/gpl-3.0.txt). The
packaging script checks each SHA-256 and copies both texts into the runtime
and corresponding-source archive.
