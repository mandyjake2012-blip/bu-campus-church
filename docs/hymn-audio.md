# Hymn recordings

All 695 Seventh-day Adventist Hymnal entries have an MP3 recording from the user-selected [cevr/sda-hymns mp3 collection](https://github.com/cevr/sda-hymns/tree/main/mp3). The source catalog states that its files follow the English hymnal order and credits sdahymnals.com for the recordings.

The catalog is pinned to source commit `52858673be3566793a7d28d62686c7e8eb372fe4`. It contains file paths, titles and byte sizes, with no new lyric imports. Number prefixes are unique from 001 through 695; title differences were checked against the source metadata. Eleven source filenames use shortened titles or spelling variants.

Open a hymn and use its audio controls to play, pause, seek or change speed. Recordings stream from the selected repository when online; the 1,577,572,501-byte collection is not bundled into the app or automatically downloaded.

Choose **Save audio offline** to keep an individual recording on that device. Full-file size is verified before saving; partial downloads cannot replace a complete copy. Saved audio opens from a local blob, supports seeking without a connection and survives service-worker updates. **Remove offline audio** frees that recording's space. Clearing site data also removes downloads, and browsers may reclaim storage under space pressure.

Audio pauses and releases its source when leaving a hymn. Background church-data refreshes do not interrupt an actively playing recording.

The pre-existing imported lyric dataset duplicates hymn 189 under number 192. The reader labels 192 correctly as **O Shepherd Divine**, shows its correct recording and temporarily hides the duplicated words pending corrected text. The original import remains unchanged.
