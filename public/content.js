/* BU Kampala Campus Church companion: app content.
   CHURCH holds the church's own details. The church office fills these in;
   any value left empty shows "Ask the church office" in the app. */
window.CHURCH = {
  name: "Bugema University Kampala Campus Church",
  short: "BU Kampala Campus Church",
  city: "Kampala", lat: 0.3476, lon: 32.5825, utcOffset: 3,
  pastor: "", pastorRole: "Campus Chaplain",
  phone: "", whatsapp: "", email: "",
  livestream: "",            // e.g. a YouTube or Facebook page link
  momo: "", airtel: "",      // merchant / pay codes for tithe and offerings
  schedule: [
    ["Sabbath School", "Saturday", ""],
    ["Divine service", "Saturday", ""],
    ["AY program", "Saturday afternoon", ""],
    ["Vespers", "Friday evening", ""],
    ["Mid-week prayer meeting", "Wednesday", ""]
  ],
  serviceHymns: [],          // e.g. [1, 108, 506] for this Sabbath's opening, praise and closing hymns
  ministries: ["Adventist Youth", "Pathfinders", "Adventurers", "Dorcas & ACS", "Choir & music", "Health ministry", "Campus evangelism", "Sabbath School"],
  events: []                 // e.g. ["2026-12-04", "Vespers & AY program", "Campus church hall"]
};

/* SDA Hymnal: public-domain texts only. Numbers follow the 1985 Seventh-day Adventist Hymnal. */
window.HYMNS = [
  { n: 1, t: "Praise to the Lord", s: "Worship", v: [
    "Praise to the Lord, the Almighty, the King of creation!\nO my soul, praise Him, for He is thy health and salvation!\nAll ye who hear, now to His temple draw near;\nJoin me in glad adoration!",
    "Praise to the Lord, who o'er all things so wondrously reigneth,\nShelters thee under His wings, yea, so gently sustaineth!\nHast thou not seen how thy desires e'er have been\nGranted in what He ordaineth?",
    "Praise to the Lord, who doth prosper thy work and defend thee;\nSurely His goodness and mercy here daily attend thee.\nPonder anew what the Almighty can do,\nIf with His love He befriend thee.",
    "Praise to the Lord, O let all that is in me adore Him!\nAll that hath life and breath, come now with praises before Him.\nLet the Amen sound from His people again,\nGladly for aye we adore Him."] },
  { n: 12, t: "Joyful, Joyful, We Adore Thee", s: "Worship", v: [
    "Joyful, joyful, we adore Thee, God of glory, Lord of love;\nHearts unfold like flowers before Thee, opening to the sun above.\nMelt the clouds of sin and sadness; drive the dark of doubt away;\nGiver of immortal gladness, fill us with the light of day!",
    "All Thy works with joy surround Thee, earth and heaven reflect Thy rays,\nStars and angels sing around Thee, center of unbroken praise.\nField and forest, vale and mountain, flowery meadow, flashing sea,\nSinging bird and flowing fountain call us to rejoice in Thee.",
    "Thou art giving and forgiving, ever blessing, ever blest,\nWellspring of the joy of living, ocean depth of happy rest!\nThou our Father, Christ our Brother, all who live in love are Thine;\nTeach us how to love each other, lift us to the joy divine."] },
  { n: 50, t: "Abide With Me", s: "Evening", v: [
    "Abide with me: fast falls the eventide;\nThe darkness deepens; Lord, with me abide.\nWhen other helpers fail and comforts flee,\nHelp of the helpless, O abide with me.",
    "Swift to its close ebbs out life's little day;\nEarth's joys grow dim; its glories pass away;\nChange and decay in all around I see;\nO Thou who changest not, abide with me.",
    "I need Thy presence every passing hour.\nWhat but Thy grace can foil the tempter's power?\nWho, like Thyself, my guide and stay can be?\nThrough cloud and sunshine, Lord, abide with me.",
    "Hold Thou Thy cross before my closing eyes;\nShine through the gloom and point me to the skies.\nHeaven's morning breaks, and earth's vain shadows flee;\nIn life, in death, O Lord, abide with me."] },
  { n: 73, t: "Holy, Holy, Holy", s: "Worship", v: [
    "Holy, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee;\nHoly, holy, holy, merciful and mighty!\nGod in three Persons, blessed Trinity!",
    "Holy, holy, holy! All the saints adore Thee,\nCasting down their golden crowns around the glassy sea;\nCherubim and seraphim falling down before Thee,\nWhich wert, and art, and evermore shalt be.",
    "Holy, holy, holy! Though the darkness hide Thee,\nThough the eye of sinful man Thy glory may not see;\nOnly Thou art holy; there is none beside Thee,\nPerfect in power, in love, and purity.",
    "Holy, holy, holy! Lord God Almighty!\nAll Thy works shall praise Thy name, in earth, and sky, and sea;\nHoly, holy, holy, merciful and mighty!\nGod in three Persons, blessed Trinity!"] },
  { n: 100, t: "Great Is Thy Faithfulness", s: "Worship", r: "Great is Thy faithfulness! Great is Thy faithfulness!\nMorning by morning new mercies I see;\nAll I have needed Thy hand hath provided;\nGreat is Thy faithfulness, Lord, unto me!", v: [
    "Great is Thy faithfulness, O God my Father;\nThere is no shadow of turning with Thee;\nThou changest not, Thy compassions, they fail not;\nAs Thou hast been, Thou forever wilt be.",
    "Summer and winter, and springtime and harvest,\nSun, moon, and stars in their courses above\nJoin with all nature in manifold witness\nTo Thy great faithfulness, mercy, and love.",
    "Pardon for sin and a peace that endureth,\nThine own dear presence to cheer and to guide;\nStrength for today and bright hope for tomorrow,\nBlessings all mine, with ten thousand beside!"] },
  { n: 108, t: "Amazing Grace", s: "Grace", v: [
    "Amazing grace! How sweet the sound\nThat saved a wretch like me!\nI once was lost, but now am found;\nWas blind, but now I see.",
    "'Twas grace that taught my heart to fear,\nAnd grace my fears relieved;\nHow precious did that grace appear\nThe hour I first believed!",
    "Through many dangers, toils, and snares,\nI have already come;\n'Tis grace hath brought me safe thus far,\nAnd grace will lead me home.",
    "The Lord has promised good to me,\nHis word my hope secures;\nHe will my shield and portion be\nAs long as life endures.",
    "When we've been there ten thousand years,\nBright shining as the sun,\nWe've no less days to sing God's praise\nThan when we'd first begun."] },
  { n: 300, t: "Rock of Ages", s: "Grace", v: [
    "Rock of Ages, cleft for me,\nLet me hide myself in Thee;\nLet the water and the blood,\nFrom Thy wounded side which flowed,\nBe of sin the double cure,\nSave from wrath and make me pure.",
    "Not the labors of my hands\nCan fulfill Thy law's demands;\nCould my zeal no respite know,\nCould my tears forever flow,\nAll for sin could not atone;\nThou must save, and Thou alone.",
    "Nothing in my hand I bring,\nSimply to Thy cross I cling;\nNaked, come to Thee for dress;\nHelpless, look to Thee for grace;\nFoul, I to the fountain fly;\nWash me, Savior, or I die.",
    "While I draw this fleeting breath,\nWhen mine eyes shall close in death,\nWhen I soar to worlds unknown,\nSee Thee on Thy judgment throne,\nRock of Ages, cleft for me,\nLet me hide myself in Thee."] },
  { n: 462, t: "Blessed Assurance", s: "Assurance", r: "This is my story, this is my song,\nPraising my Savior all the day long;\nThis is my story, this is my song,\nPraising my Savior all the day long.", v: [
    "Blessed assurance, Jesus is mine!\nO what a foretaste of glory divine!\nHeir of salvation, purchase of God,\nBorn of His Spirit, washed in His blood.",
    "Perfect submission, perfect delight,\nVisions of rapture now burst on my sight;\nAngels descending bring from above\nEchoes of mercy, whispers of love.",
    "Perfect submission, all is at rest;\nI in my Savior am happy and blest,\nWatching and waiting, looking above,\nFilled with His goodness, lost in His love."] },
  { n: 499, t: "What a Friend We Have in Jesus", s: "Prayer", v: [
    "What a Friend we have in Jesus,\nAll our sins and griefs to bear!\nWhat a privilege to carry\nEverything to God in prayer!\nO what peace we often forfeit,\nO what needless pain we bear,\nAll because we do not carry\nEverything to God in prayer!",
    "Have we trials and temptations?\nIs there trouble anywhere?\nWe should never be discouraged;\nTake it to the Lord in prayer.\nCan we find a friend so faithful\nWho will all our sorrows share?\nJesus knows our every weakness;\nTake it to the Lord in prayer.",
    "Are we weak and heavy laden,\nCumbered with a load of care?\nPrecious Savior, still our refuge;\nTake it to the Lord in prayer.\nDo thy friends despise, forsake thee?\nTake it to the Lord in prayer!\nIn His arms He'll take and shield thee;\nThou wilt find a solace there."] },
  { n: 506, t: "A Mighty Fortress", s: "Assurance", v: [
    "A mighty fortress is our God,\nA bulwark never failing;\nOur helper He amid the flood\nOf mortal ills prevailing.\nFor still our ancient foe\nDoth seek to work us woe;\nHis craft and power are great,\nAnd, armed with cruel hate,\nOn earth is not his equal.",
    "Did we in our own strength confide,\nOur striving would be losing;\nWere not the right Man on our side,\nThe Man of God's own choosing.\nDost ask who that may be?\nChrist Jesus, it is He;\nLord Sabaoth His name,\nFrom age to age the same,\nAnd He must win the battle.",
    "And though this world, with devils filled,\nShould threaten to undo us,\nWe will not fear, for God hath willed\nHis truth to triumph through us.\nThe prince of darkness grim,\nWe tremble not for him;\nHis rage we can endure,\nFor lo! his doom is sure;\nOne little word shall fell him.",
    "That word above all earthly powers,\nNo thanks to them, abideth;\nThe Spirit and the gifts are ours\nThrough Him who with us sideth.\nLet goods and kindred go,\nThis mortal life also;\nThe body they may kill:\nGod's truth abideth still;\nHis kingdom is forever."] },
  { n: 530, t: "It Is Well With My Soul", s: "Assurance", r: "It is well with my soul,\nIt is well, it is well with my soul.", v: [
    "When peace, like a river, attendeth my way,\nWhen sorrows like sea billows roll;\nWhatever my lot, Thou hast taught me to say,\nIt is well, it is well with my soul.",
    "Though Satan should buffet, though trials should come,\nLet this blest assurance control,\nThat Christ hath regarded my helpless estate,\nAnd hath shed His own blood for my soul.",
    "My sin, oh, the bliss of this glorious thought!\nMy sin, not in part but the whole,\nIs nailed to the cross, and I bear it no more,\nPraise the Lord, praise the Lord, O my soul!",
    "And, Lord, haste the day when my faith shall be sight,\nThe clouds be rolled back as a scroll;\nThe trump shall resound, and the Lord shall descend,\nEven so, it is well with my soul."] }
];

/* Daily devotions: KJV verse (text loaded from the Bible), a short reflection,
   and where given an Ellen G. White line from a public-domain book. */
window.DEVOTIONS = [
  { ref: ["Psalms", 23, 1, 3], title: "The Shepherd who restores", body: "A shepherd does not wait for the sheep to find the pasture. He leads. Whatever this week asks of you, you are not walking it alone; ask Him to lead you today to rest you did not know you needed.", egw: ["Prayer is the opening of the heart to God as to a friend.", "Steps to Christ, p. 93"] },
  { ref: ["Philippians", 4, 6, 7], title: "Careful for nothing", body: "Paul writes from a prison cell, not a comfortable office. Peace here is not the absence of trouble but the presence of God guarding the heart. Name one worry and hand it over in prayer before you open your books.", egw: ["Keep your wants, your joys, your sorrows, your cares, and your fears before God.", "Steps to Christ, p. 100"] },
  { ref: ["Psalms", 19, 1, 2], title: "The sky is preaching", body: "On your walk across campus today, look up. Every sunrise over Kampala is a sermon without words. Creation keeps speaking of a God who is good and who cares for small things.", egw: ["Nature and revelation alike testify of God's love.", "Steps to Christ, p. 9"] },
  { ref: ["Lamentations", 3, 22, 23], title: "New every morning", body: "Yesterday's failures do not cancel today's mercy. God's faithfulness is not a reward for a good week; it is the ground you stand on. Begin again this morning." },
  { ref: ["Joshua", 1, 9, 9], title: "Strong and courageous", body: "God did not tell Joshua the road would be easy, only that He would be there. Exams, money, family, the future: courage grows when we remember who walks with us.", egw: ["We have nothing to fear for the future, except as we shall forget the way the Lord has led us, and His teaching in our past history.", "Life Sketches, p. 196"] },
  { ref: ["Exodus", 20, 8, 11], title: "A gift in time", body: "The Sabbath is a palace in time that God built before any temple. As the week closes, prepare your heart as you prepare your room: make space to rest in Him." },
  { ref: ["John", 14, 1, 3], title: "He is coming back", body: "Jesus' last evening with His friends was full of promises. The blessed hope is not an escape from life but the reason to live it faithfully. He keeps His word." },
  { ref: ["Proverbs", 3, 5, 6], title: "Directed paths", body: "Our understanding is limited; His is not. Bring your plans, your course choices and your relationships to Him first, and trust Him with the parts you cannot yet see." },
  { ref: ["Micah", 6, 8, 8], title: "What the Lord requires", body: "Justice, mercy and humility are not a checklist for Sabbath only. They show in how we treat the cleaner, the roommate and the stranger at the taxi stage.", egw: ["Christ's method alone will give true success in reaching the people.", "The Ministry of Healing, p. 143"] },
  { ref: ["Isaiah", 40, 29, 31], title: "Wings like eagles", body: "Even young people grow tired. Strength for the long semester comes from waiting on the Lord, not from trying harder alone. Rest in Him and rise." },
  { ref: ["Romans", 8, 38, 39], title: "Nothing can separate", body: "Paul lists everything that might come between us and God, and crosses each one out. Whatever you feel today, the love of God in Christ holds you fast." },
  { ref: ["1 Corinthians", 10, 31, 31], title: "To the glory of God", body: "Faith reaches the dinner table, the gym and the sleep schedule. Caring for the body God made is part of worship. Choose one healthy habit to honour Him this week." },
  { ref: ["Matthew", 5, 14, 16], title: "Light on a hill", body: "A campus church is a city on a hill. Your kindness in a lecture room may be the only sermon a classmate hears this week. Let it shine." },
  { ref: ["Psalms", 46, 1, 3], title: "A very present help", body: "When the ground shakes, God is not far away waiting to be called. He is present, already there. Be still and know that He is God.", egw: ["The greatest want of the world is the want of men, men who will not be bought or sold, men who in their inmost souls are true and honest.", "Education, p. 57"] }
];

/* Bible study guides: each question is answered by the Bible itself (KJV). */
window.GUIDES = [
  { t: "God's love for you", q: [
    ["How much does God love the world?", ["John", 3, 16, 17]],
    ["What is God's very nature?", ["1 John", 4, 8, 10]],
    ["How long has God loved you?", ["Jeremiah", 31, 3, 3]],
    ["Did God wait for us to be good first?", ["Romans", 5, 8, 8]]] },
  { t: "The Bible: God's Word", q: [
    ["Where did the Scriptures come from?", ["2 Timothy", 3, 16, 17]],
    ["How did the prophets write?", ["2 Peter", 1, 20, 21]],
    ["What does God's word do for my path?", ["Psalms", 119, 105, 105]],
    ["What did Jesus say about God's word?", ["John", 17, 17, 17]]] },
  { t: "The Sabbath: God's gift of rest", q: [
    ["When did God make the Sabbath?", ["Genesis", 2, 1, 3]],
    ["What does the fourth commandment say?", ["Exodus", 20, 8, 11]],
    ["For whom was the Sabbath made?", ["Mark", 2, 27, 28]],
    ["What was Jesus' custom on the Sabbath?", ["Luke", 4, 16, 16]],
    ["How should we keep the Sabbath?", ["Isaiah", 58, 13, 14]],
    ["Will the Sabbath be kept in the new earth?", ["Isaiah", 66, 22, 23]]] },
  { t: "The Second Coming of Jesus", q: [
    ["What did Jesus promise His disciples?", ["John", 14, 1, 3]],
    ["How will Jesus return?", ["Acts", 1, 9, 11]],
    ["Who will see Him come?", ["Revelation", 1, 7, 7]],
    ["What happens to the faithful dead?", ["1 Thessalonians", 4, 16, 17]],
    ["Will His coming be secret?", ["Matthew", 24, 27, 27]]] },
  { t: "What happens when we die?", q: [
    ["What do the dead know?", ["Ecclesiastes", 9, 5, 6]],
    ["What happens to a person's thoughts at death?", ["Psalms", 146, 4, 4]],
    ["How did Jesus describe death?", ["John", 11, 11, 14]],
    ["When do believers receive immortality?", ["1 Corinthians", 15, 51, 54]]] },
  { t: "Salvation by grace", q: [
    ["Who has sinned?", ["Romans", 3, 23, 23]],
    ["What is the wage of sin, and the gift of God?", ["Romans", 6, 23, 23]],
    ["How are we saved?", ["Ephesians", 2, 8, 10]],
    ["What happens when we confess?", ["1 John", 1, 9, 9]],
    ["Is there any other way?", ["Acts", 4, 12, 12]]] },
  { t: "Health and the body", q: [
    ["Whose is my body?", ["1 Corinthians", 6, 19, 20]],
    ["What should guide what I eat and drink?", ["1 Corinthians", 10, 31, 31]],
    ["Does God care about my health?", ["3 John", 1, 2, 2]],
    ["What was the original diet?", ["Genesis", 1, 29, 29]]] },
  { t: "Christ in the heavenly sanctuary", q: [
    ["Why did God ask Israel to build a sanctuary?", ["Exodus", 25, 8, 9]],
    ["Where does Christ minister now?", ["Hebrews", 8, 1, 2]],
    ["How should this change how I pray?", ["Hebrews", 4, 14, 16]]] }
];

/* Children's corner: short retellings written for this app, with the Bible passage to read together. */
window.STORIES = [
  { t: "God makes a beautiful world", ref: ["Genesis", 1, 1, 1], age: "3+", body: [
    "In the very beginning there was no sun, no trees and no people. Then God spoke. \"Let there be light!\" And light shone everywhere.",
    "Day by day God made more good things: the blue sky, the water and the dry land, mango trees and banana plants, the sun and the moon and the twinkling stars.",
    "He filled the lakes with fish and the sky with birds. He made cows and goats, lions and tiny ants.",
    "Then God made the first man and woman, Adam and Eve, and He loved them very much. On the seventh day God rested and made it a special, happy day: the Sabbath.",
    "Every time you see a sunrise or a flower, remember: God made it, and He made you too." ] },
  { t: "Noah builds a big boat", ref: ["Genesis", 6, 22, 22], age: "4+", body: [
    "Long ago, people had forgotten God. But Noah loved Him. One day God said, \"Noah, build a very big boat, an ark, because a flood is coming.\"",
    "Noah obeyed. He hammered and sawed for many years while people laughed. Noah kept working and kept inviting them to come in.",
    "Then the animals came, two by two: elephants, giraffes, rabbits and birds. Noah's family went inside, and God shut the door.",
    "Rain fell for forty days and forty nights. The ark floated safely on the water.",
    "When the land was dry again, God put a rainbow in the sky. It was His promise: \"I will never flood the whole earth again.\" God always keeps His promises." ] },
  { t: "David and the giant", ref: ["1 Samuel", 17, 45, 45], age: "5+", body: [
    "The army of Israel was afraid. A giant named Goliath shouted every day, \"Send someone to fight me!\" Nobody wanted to go.",
    "David was only a shepherd boy who brought food to his brothers. But he trusted God. \"God helped me save my sheep from a lion and a bear,\" he said. \"He will help me now.\"",
    "David did not wear the king's heavy armour. He took his sling and five smooth stones from the stream.",
    "\"You come with a sword,\" David told Goliath, \"but I come in the name of the Lord.\" He swung his sling, the stone flew, and the giant fell down.",
    "When you face something big and scary, remember David. God is bigger than any giant." ] },
  { t: "Daniel in the lions' den", ref: ["Daniel", 6, 22, 22], age: "5+", body: [
    "Daniel loved to pray. Three times every day he knelt by his window and talked to God.",
    "Some jealous men tricked the king into making a law: \"Nobody may pray to anyone except the king for thirty days!\"",
    "Daniel kept praying anyway. So the soldiers threw him into a den full of hungry lions.",
    "All night the king could not sleep. Early in the morning he ran to the den. \"Daniel! Has your God saved you?\" \"Yes!\" Daniel called. \"God sent His angel and shut the lions' mouths!\"",
    "Daniel was safe because he trusted God. You can talk to God anytime, anywhere, too." ] },
  { t: "A boy shares his lunch", ref: ["John", 6, 9, 11], age: "4+", body: [
    "One day thousands of people followed Jesus to a hillside to hear Him teach. By evening everyone was hungry.",
    "There was no shop nearby. But one boy had a small lunch: five little loaves of bread and two small fish.",
    "He gave it all to Jesus. Jesus thanked God for the food and began to share it.",
    "Everyone ate until they were full, more than five thousand people! And there were twelve baskets of food left over.",
    "When we give Jesus what we have, even something small, He can do great things with it." ] },
  { t: "The lost sheep", ref: ["Luke", 15, 4, 6], age: "3+", body: [
    "Jesus told a story about a shepherd who had one hundred sheep. He knew each one by name.",
    "One evening he counted: ninety-seven, ninety-eight, ninety-nine... One little sheep was missing!",
    "The shepherd did not say, \"Ninety-nine is enough.\" He went out into the dark, over rocks and through thorny bushes, calling and searching.",
    "At last he found the little sheep, put it on his shoulders, and carried it home. \"Rejoice with me!\" he told his friends. \"I found my lost sheep!\"",
    "Jesus is our Good Shepherd. He loves every one of us, and He never stops looking for us." ] }
];

/* Ellen G. White books: read free at the Ellen G. White Estate's official site. */
window.EGW = [
  ["Steps to Christ", "1892", "13 chapters", "#0B1E66"],
  ["The Desire of Ages", "1898", "87 chapters", "#FFFFFF"],
  ["The Great Controversy", "1911", "42 chapters", "#1A3DB8"],
  ["Patriarchs and Prophets", "1890", "73 chapters", "#DCE5FF"],
  ["Prophets and Kings", "1917", "60 chapters", "#0B1E66"],
  ["The Acts of the Apostles", "1911", "58 chapters", "#FFFFFF"],
  ["Christ's Object Lessons", "1900", "Parables", "#1A3DB8"],
  ["The Ministry of Healing", "1905", "Health", "#DCE5FF"],
  ["Education", "1903", "Christian education", "#0B1E66"],
  ["Thoughts from the Mount of Blessing", "1896", "Sermon on the Mount", "#FFFFFF"]
];
