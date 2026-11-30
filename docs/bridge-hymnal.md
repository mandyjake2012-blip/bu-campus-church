# Bridge Hymnal

The Hymns tab has separate **SDA Hymnal** and **Bridge Hymnal** selectors. Search, categories and favourites apply to the selected collection. Opening a hymn remembers its collection, so Back returns to the correct list.

The supplied *Bridge Hymnal Re-arranged-1.pdf* contains 644 numbered hymns and seven additional lettered versions, giving 651 entries. The printed booklet spreads are duplicated in reverse order. Import reads each logical page once, excludes the alphabetical index, preserves lyric wording and syllabification, and joins words split at a line break. Italic refrain blocks are kept separately from stanzas.

Bridge identifiers use the `BRIDGE-` prefix and preserve printed alternate letters, such as `BRIDGE-192A`, `BRIDGE-343A` and `BRIDGE-343B`. Numeric SDA favourites remain compatible with existing backups. Bridge favourites and collection preference now survive backup and restore.

The PDF misprints the headings for Under His Wings and We Have an Anchor; import follows its index as 274 and 275 and keeps an explanatory source note in the data. Repeated headings at 47 and the incomplete erroneous block before the complete hymn 96 are not duplicated in the imported text. Source spelling is otherwise retained.

The complete Bridge text is bundled with the live app and its service-worker cache, allowing offline reading after the update loads. SDA MP3 recordings are not assigned to Bridge songs by number. The user-supplied hymn text is excluded from the public GitHub source repository, consistent with the other uploaded reading collections.
