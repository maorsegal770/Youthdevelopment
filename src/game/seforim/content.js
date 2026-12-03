// Story content for "ה' טבת – מסע הספרים" (Hebrew + English).
// Facts are based on the Chabadpedia article "פרשת הספרים".

export const UI = {
  he: {
    title: "ה' טבת – מסע הספרים",
    subtitle: 'הצטרפו למסע של ספריית חב"ד – מליובאוויטש ועד 770!',
    play: 'יוצאים לדרך!',
    continue: 'המשך',
    start: 'התחל',
    map: 'מפת המסע',
    chooseHero: 'בחרו גיבור:',
    boy: 'ילד',
    girl: 'ילדה',
    loading: 'בונים את העולם…',
    paused: 'הפסקה',
    resume: 'המשך לשחק',
    backToMap: 'חזרה למפה',
    chapter: 'פרק',
    locked: 'נעול',
    complete: 'הפרק הושלם!',
    nextChapter: 'לפרק הבא',
    controls: 'חיצים / WASD – הליכה · רווח – קפיצה · גרירת עכבר – סיבוב מצלמה',
    touchControls: 'ג׳ויסטיק – הליכה · כפתור – קפיצה',
    jump: 'קפיצה',
    didYouKnow: 'הידעת?',
    gotIt: 'הבנתי!',
    listen: 'הקראה',
    carrying: 'בידיים',
    stars: 'כוכבים',
    quizTitle: 'רגע לפני ההחלטה – מה למדנו?',
    quizRight: 'נכון מאוד! 👏',
    quizWrong: 'כמעט! נסו שוב 🙂',
    question: 'שאלה',
    shopTitle: 'בית מלא ספרים',
    shopIntro: 'הרבי נתן לכל אחד 2 דולר: דולר אחד לצדקה ודולר אחד לקניית ספרים. גם אתם קיבלתם!',
    tzedakahStep: 'קודם כל – שימו דולר אחד בקופת הצדקה',
    putTzedakah: 'לשים בקופה 🪙',
    buyStep: 'עכשיו בחרו ספרים לספרייה הפרטית שלכם. כל כוכב שהרווחתם במסע שווה מטבע!',
    coins: 'מטבעות',
    buy: 'לקנות',
    myShelf: 'המדף שלי',
    finish: 'סיימתי!',
    certTitle: 'תעודת שומר הספרים',
    certText: 'השלמת את מסע הספרים ובנית ספרייה משלך. שמור על הספרים, למד בהם – והם ישמחו!',
    playAgain: 'לשחק שוב',
    lang: 'English',
    sound: 'קול',
    restart: 'להתחיל מחדש',
    saved: 'ניצלו',
    webglTitle: 'המכשיר חוסם גרפיקה בתלת-ממד',
    webglText: 'המשחק צריך גרפיקה בתלת-ממד (WebGL), והדפדפן חוסם אותה. באייפון זה קורה בדרך כלל כש"מצב נעילה" מופעל.',
    webglSteps: ['ב-Safari, לחצו על כפתור הגדרות הדף שליד שורת הכתובת', 'בחרו "הגדרות אתר" (Website Settings)', 'כבו את "מצב נעילה" לאתר הזה בלבד', 'הדף ייטען מחדש והמשחק יעבוד'],
    webglOther: 'במכשיר אחר: עדכנו את הדפדפן או נסו דפדפן אחר.',
    retry: 'לנסות שוב',
    lost: 'אבדו',
  },
  en: {
    title: 'Hey Teves – The Journey of the Books',
    subtitle: 'Join the journey of the Chabad library – from Lubavitch all the way to 770!',
    play: "Let's go!",
    continue: 'Continue',
    start: 'Start',
    map: 'Journey map',
    chooseHero: 'Choose your hero:',
    boy: 'Boy',
    girl: 'Girl',
    loading: 'Building the world…',
    paused: 'Paused',
    resume: 'Keep playing',
    backToMap: 'Back to map',
    chapter: 'Chapter',
    locked: 'Locked',
    complete: 'Chapter complete!',
    nextChapter: 'Next chapter',
    controls: 'Arrows / WASD – walk · Space – jump · Drag mouse – turn camera',
    touchControls: 'Joystick – walk · Button – jump',
    jump: 'Jump',
    didYouKnow: 'Did you know?',
    gotIt: 'Got it!',
    listen: 'Read aloud',
    carrying: 'Carrying',
    stars: 'Stars',
    quizTitle: "Before the judge decides – what did we learn?",
    quizRight: 'Exactly right! 👏',
    quizWrong: 'Almost! Try again 🙂',
    question: 'Question',
    shopTitle: 'A Home Full of Books',
    shopIntro: 'The Rebbe gave everyone 2 dollars: one for tzedakah and one for buying sefarim. You got them too!',
    tzedakahStep: 'First – put one dollar in the tzedakah box',
    putTzedakah: 'Put it in 🪙',
    buyStep: 'Now choose sefarim for your own library. Every star you earned on the journey is worth a coin!',
    coins: 'Coins',
    buy: 'Buy',
    myShelf: 'My shelf',
    finish: "I'm done!",
    certTitle: 'Guardian of the Books Certificate',
    certText: 'You completed the Journey of the Books and built a library of your own. Take care of your sefarim and learn from them!',
    playAgain: 'Play again',
    lang: 'עברית',
    sound: 'Sound',
    restart: 'Start over',
    saved: 'saved',
    webglTitle: 'This device is blocking 3D graphics',
    webglText: 'The game needs 3D graphics (WebGL) and the browser is blocking it. On iPhone this usually happens when Lockdown Mode is on.',
    webglSteps: ['In Safari, tap the page settings button next to the address bar', 'Choose "Website Settings"', 'Turn off Lockdown Mode for this site only', 'The page reloads and the game will work'],
    webglOther: 'On another device: update the browser or try a different one.',
    retry: 'Try again',
    lost: 'lost',
  },
};

export const CHAPTERS = [
  {
    id: 'lubavitch',
    emoji: '🏡',
    title: { he: 'ליובאוויטש', en: 'Lubavitch' },
    story: {
      he: 'עוד מימי הרביים הראשונים אספו בחב"ד ספרים וכתבי יד. הסתובבו בעיירה ואספו את הספרים של הרביים – חלקם מחכים בראש מגדלי הארגזים! קפצו מארגז לארגז, או עלו במעלית.',
      en: 'Since the days of the first Rebbes, Chabad collected books and manuscripts. Walk around the town and gather the Rebbes\' books – some are waiting on top of the crate towers! Jump from crate to crate, or ride the lift.',
    },
    goal: { he: 'אספו 6 ספרים (3 מהם בראש המגדלים)', en: 'Collect 6 books (3 are on top of the towers)' },
    goalBonus: { he: 'אספו 3 ספרים. ספרי המגדלים הם בונוס – למי שרוצה לטפס!', en: 'Collect 3 books. The tower books are a bonus – for anyone who wants to climb!' },
    facts: [
      { he: 'עוד מימי הרביים הראשונים של חב"ד היה קיים אוסף ספרים וכתבי יד.', en: 'Since the time of the first Chabad Rebbes there was a collection of books and manuscripts.' },
      { he: 'לאדמו"ר הזקן היה אוסף של כ-100 ספרים – כמות גדולה מאוד ברוסיה של אותם ימים.', en: 'The Alter Rebbe had about 100 books – a very large number in Russia in those days.' },
      { he: 'לאדמו"ר האמצעי היה אוסף גדול יותר – של כ-611 ספרים.', en: 'The Mitteler Rebbe had an even bigger collection – about 611 books.' },
      { he: 'הצמח צדק יצר אוסף גדול: יותר מעשרה ארונות ספרים!', en: 'The Tzemach Tzedek built a big collection: more than ten bookcases!' },
      { he: 'כל אדמו"ר שבא אחריו הרחיב את הספרייה עוד ועוד.', en: 'Each Rebbe after him made the library bigger and bigger.' },
      { he: 'במלחמת העולם הראשונה עבר הרבי הרש"ב לרוסטוב, והספרים הופקדו במחסן במוסקבה.', en: 'In World War One the Rebbe Rashab moved to Rostov, and the books were left in a warehouse in Moscow.' },
    ],
  },
  {
    id: 'otwock',
    emoji: '🚂',
    title: { he: 'ריגה ואוטווצק', en: 'Riga & Otwock' },
    story: {
      he: 'הרבי הריי"צ בנה ספרייה חדשה ולקח אותה איתו לריגה ולאוטווצק שבפולין. המלחמה מתקרבת – צריך לארוז את הספרים בארגזים ולהעמיס אותם על הרכבת!',
      en: 'The Rebbe Rayatz built a new library and took it with him to Riga and to Otwock in Poland. The war is coming – pack the books into crates and load them onto the train!',
    },
    goal: { he: 'אספו 5 ספרים, ודחפו לרכבת 4 ארגזים לפי סדר הכרכים: א, ב, ג, ד – לפני שהרכבת יוצאת!', en: 'Collect 5 books, and push 4 crates onto the train in volume order: 1, 2, 3, 4 – before the train leaves!' },
    facts: [
      { he: 'בשנת תרפ"ד החל הרבי הריי"צ לאסוף ספרים לספרייה חדשה.', en: 'In 5684 (1924) the Rebbe Rayatz began gathering books for a new library.' },
      { he: 'יסודה של הספרייה החדשה היה אוסף של כ-5,000 ספרים.', en: 'The new library started with a collection of about 5,000 books.' },
      { he: 'אחרי גאולת י"ב-י"ג תמוז יצא הרבי מרוסיה, והוציא איתו גם את הספרייה – לריגה.', en: 'After the liberation of 12-13 Tammuz the Rebbe left Russia and took the library with him – to Riga.' },
      { he: 'בהמשך עברה הספרייה יחד עם הרבי לעיר אוטווצק שבפולין.', en: 'Later the library moved with the Rebbe to the town of Otwock in Poland.' },
      { he: 'כשפרצה מלחמת העולם השנייה נארזו הספרים בכ-110 ארגזים ונשארו באוטווצק.', en: 'When World War Two broke out, the books were packed into about 110 crates and stayed in Otwock.' },
    ],
  },
  {
    id: 'ship',
    emoji: '🚢',
    title: { he: 'המסע באונייה', en: 'The Voyage' },
    story: {
      he: 'הארגזים בדרך לאמריקה! הגלים מטלטלים את האונייה והארגזים מחליקים. דחפו אותם אל פתח הבטן של האונייה לפני שייפלו למים!',
      en: 'The crates are on their way to America! The waves rock the ship and the crates slide around. Push them into the ship\'s hold before they fall into the sea!',
    },
    goal: { he: 'הצילו כמה שיותר ארגזים – ואז נווטו את האונייה בין הקרחונים עד אמריקה', en: 'Save as many crates as you can – then steer the ship between the icebergs to America' },
    facts: [
      { he: 'הוצאת הספרים מאירופה בזמן המלחמה הייתה עבודה קשה מאוד.', en: 'Getting the books out of Europe during the war was very hard work.' },
      { he: 'אגודת חסידי חב"ד בארצות הברית ביקשה מממשלת אמריקה לעזור בהצלת הספרים.', en: 'Agudas Chassidei Chabad in America asked the US government to help rescue the books.' },
      { he: 'בחודש סיוון תש"א הגיעו רוב הספרים – 93 ארגזים – לארצות הברית.', en: 'In Sivan 5701 (1941) most of the books – 93 crates – arrived in America.' },
      { he: 'שאר 17 הארגזים נשארו באירופה ואבדו.', en: 'The other 17 crates stayed in Europe and were lost.' },
    ],
  },
  {
    id: '770',
    emoji: '🏛️',
    title: { he: '770', en: '770' },
    story: {
      he: 'הספרים הגיעו ל-770! אבל אוי – ספרים התחילו להיעלם מהספרייה. היכנסו לספרייה, מצאו את המצלמה הנסתרת, גלו לפי הצילומים איפה הוסתרו הספרים – והחזירו אותם למדף!',
      en: 'The books arrived at 770! But oh no – books started disappearing from the library. Go into the library, find the hidden camera, use its footage to discover where the books were hidden – and bring them back to the shelf!',
    },
    goal: { he: 'היכנסו ל-770, מצאו את המצלמה והחזירו 4 ספרים למדף', en: 'Enter 770, find the camera and return 4 books to the shelf' },
    facts: [
      { he: 'כשהספרים הגיעו לאמריקה, הם הוכנסו לבניין 770 – רובם בקומת הקרקע.', en: 'When the books reached America they were placed in 770 – most of them on the ground floor.' },
      { he: 'בשנת תשמ"ה הבחין הספרן שספרים חסרים בספרייה.', en: 'In 5745 (1985) the librarian noticed that books were missing.' },
      { he: 'הותקנה מצלמה נסתרת – וכך התגלה מי לוקח את הספרים.', en: 'A hidden camera was installed – and that is how they found out who was taking the books.' },
      { he: 'הרבי הסביר: הספרייה אינה רכוש פרטי – היא שייכת לכל חסידי חב"ד.', en: 'The Rebbe explained: the library is not private property – it belongs to all Chabad Chassidim.' },
      { he: 'הרבי הורה לכתוב על חזית 770: "בית אגודת חסידי חב"ד".', en: 'The Rebbe asked to write on the front of 770: "Agudas Chassidei Chabad".' },
      { he: 'הרבי רצה שהספרייה תהיה פתוחה לכולם ותהיה "אור לגויים".', en: 'The Rebbe wanted the library to be open to everyone – "a light unto the nations".' },
    ],
  },
  {
    id: 'celebration',
    emoji: '🎉',
    title: { he: 'דידן נצח!', en: 'Didan Notzach!' },
    story: {
      he: 'ה\' טבת תשמ"ז: השופט פסק שהספרייה שייכת לאגודת חסידי חב"ד! אלפי חסידים רוקדים ב-770. היכנסו למעגל ורקדו בקצב – 7 סבבים, אחד לכל יום של שמחה!',
      en: '5 Teves 5747: the judge ruled that the library belongs to Agudas Chassidei Chabad! Thousands of Chassidim are dancing at 770. Step into the circle and dance to the beat – 7 rounds, one for each day of celebration!',
    },
    goal: { he: 'היכנסו למעגל ולחצו בקצב המוזיקה (רווח או כפתור "רקדו!")', en: 'Step into the circle and tap to the beat (Space or the "Dance!" button)' },
    facts: [
      { he: 'פסק הדין ניתן בה\' טבת תשמ"ז והשתרע על 40 עמודים.', en: 'The ruling was given on 5 Teves 5747 and was 40 pages long.' },
      { he: 'השופט קבע: הספרייה שייכת לאגודת חסידי חב"ד.', en: 'The judge decided: the library belongs to Agudas Chassidei Chabad.' },
      { he: 'כשהגיעה הבשורה נהרו אלפי חסידים ל-770, רקדו ושמחו במשך 7 ימים.', en: 'When the news came, thousands of Chassidim streamed to 770 and danced and rejoiced for 7 days.' },
      { he: 'בב\' כסלו תשמ"ח הוחזרו הספרים בהצלחה לספריית אגודת חסידי חב"ד.', en: 'On 2 Kislev 5748 the books were successfully returned to the Agudas Chassidei Chabad library.' },
      { he: 'הרבי הורה להדפיס מיד את אחד הספרים שחזרו – הספר "דרך אמונה" – ולמכור אותו בדולר אחד.', en: 'The Rebbe asked to immediately print one of the returned books – "Derech Emunah" – and sell it for one dollar.' },
      { he: 'הרבי ביקש שבכל שנה יזכרו את ה\' טבת – למשל בהתוועדות.', en: 'The Rebbe asked that every year we remember 5 Teves – for example with a farbrengen.' },
      { he: 'בה\' טבת נוהגים להוסיף בלימוד תורה ולקנות ספרים חדשים.', en: 'On 5 Teves we add in Torah learning and buy new sefarim.' },
    ],
  },
  {
    id: 'home',
    emoji: '📚',
    title: { he: 'בית מלא ספרים', en: 'A Home Full of Books' },
    story: {
      he: 'עכשיו תורכם! הרבי ביקש שבכל בית יהיו ספרי קודש – וגם שלכל ילד וילדה יהיו ספרים משלהם.',
      en: "Now it's your turn! The Rebbe asked that every home have holy books – and that every boy and girl have sefarim of their own.",
    },
    goal: { he: 'בנו את הספרייה שלכם', en: 'Build your own library' },
    facts: [],
  },
];

export const QUIZ = [
  {
    q: { he: 'לכמה ספרים בערך היה לאדמו"ר האמצעי?', en: 'About how many books did the Mitteler Rebbe have?' },
    options: [{ he: '611', en: '611' }, { he: '12', en: '12' }, { he: '1,000,000', en: '1,000,000' }],
    answer: 0,
  },
  {
    q: { he: 'באיזו עיר בפולין נארזו הספרים בארגזים?', en: 'In which town in Poland were the books packed into crates?' },
    options: [{ he: 'ניו יורק', en: 'New York' }, { he: 'אוטווצק', en: 'Otwock' }, { he: 'ירושלים', en: 'Jerusalem' }],
    answer: 1,
  },
  {
    q: { he: 'כמה ארגזים הגיעו לאמריקה?', en: 'How many crates reached America?' },
    options: [{ he: '17', en: '17' }, { he: '110', en: '110' }, { he: '93', en: '93' }],
    answer: 2,
  },
  {
    q: { he: 'איך גילו שספרים נעלמים מהספרייה?', en: 'How did they find out books were disappearing?' },
    options: [{ he: 'בעזרת מצלמה נסתרת', en: 'With a hidden camera' }, { he: 'ציפור סיפרה', en: 'A bird told them' }, { he: 'הספרים צעקו', en: 'The books shouted' }],
    answer: 0,
  },
  {
    q: { he: 'למי שייכת הספרייה, לפי מה שהרבי הסביר?', en: 'Who does the library belong to, as the Rebbe explained?' },
    options: [{ he: 'לאדם אחד', en: 'To one person' }, { he: 'לכל חסידי חב"ד – אגודת חסידי חב"ד', en: 'To all Chabad Chassidim – Agudas Chassidei Chabad' }, { he: 'לעיר ניו יורק', en: 'To the city of New York' }],
    answer: 1,
  },
];

export const SHOP_BOOKS = [
  { id: 'siddur', color: '#1d4ed8', name: { he: 'סידור', en: 'Siddur' }, price: 1 },
  { id: 'chumash', color: '#b91c1c', name: { he: 'חומש', en: 'Chumash' }, price: 1 },
  { id: 'tehillim', color: '#047857', name: { he: 'תהילים', en: 'Tehillim' }, price: 1 },
  { id: 'tanya', color: '#7c2d12', name: { he: 'תניא', en: 'Tanya' }, price: 2 },
  { id: 'mishnayos', color: '#6d28d9', name: { he: 'משניות', en: 'Mishnayos' }, price: 2 },
  { id: 'derechemunah', color: '#a16207', name: { he: 'דרך אמונה', en: 'Derech Emunah' }, price: 1 },
  { id: 'haggadah', color: '#be185d', name: { he: 'הגדה של פסח', en: 'Haggadah' }, price: 2 },
  { id: 'rambam', color: '#0f766e', name: { he: 'רמב"ם', en: 'Rambam' }, price: 3 },
];

export const SHOP_TIPS = [
  { he: 'לכל ילד וילדה כדאי שיהיו סידור, חומש ותהילים משלהם – בחדר שלהם.', en: 'Every boy and girl should have their own Siddur, Chumash and Tehillim – in their own room.' },
  { he: 'אל תפחדו להשתמש בספרים! אם ספר מתבלה – זה סימן שלומדים בו.', en: "Don't be afraid to use your sefarim! A worn-out book means it is being learned from." },
  { he: 'כל ספר שמוסיפים לספרייה שלכם – ספרו על כך גם לחברים!', en: 'Every book you add to your library – tell your friends about it too!' },
];

// Intro cutscene — narration approved in the "תסריט הקדמה – מסע הספרים" doc.
// Recorded narration (optional) is loaded from `intro/intro_<lang>_<NN>.mp3`.
export const INTRO_SCENES = [
  {
    dur: 10,
    he: 'זהו בניין 770 שבברוקלין, בניו יורק. בתוכו שמורה ספרייה מיוחדת מאוד – ספריית חב"ד – עם אלפי ספרים וכתבי יד יקרים.',
    en: 'This is 770, a building in Brooklyn, New York. Inside it is a very special library – the Chabad library – with thousands of precious books and manuscripts.',
  },
  {
    dur: 15,
    he: 'הספרים האלה עברו מסע ארוך: מליובאוויטש שברוסיה, דרך ריגה ואוטווצק שבפולין, ובאונייה עד אמריקה – באמצע מלחמה קשה.',
    en: 'These books went on a long journey: from Lubavitch in Russia, through Riga and Otwock in Poland, and by ship all the way to America – in the middle of a terrible war.',
  },
  {
    dur: 12,
    he: 'אבל בשנת תשמ"ה קרה משהו מוזר: ספרים התחילו להיעלם מהמדפים!',
    en: 'But in 1985, something strange happened: books started disappearing from the shelves!',
  },
  {
    dur: 10,
    he: 'האחראים על הספרייה התקינו מצלמה נסתרת – וכך התגלה מי לוקח את הספרים.',
    en: 'The people in charge of the library set up a hidden camera – and that is how they found out who was taking the books.',
  },
  {
    dur: 13,
    he: 'הרבי הסביר: הספרייה אינה שייכת לאדם אחד. היא שייכת לכל החסידים – לאגודת חסידי חב"ד.',
    en: 'The Rebbe explained: the library does not belong to one person. It belongs to all the Chassidim – to Agudas Chassidei Chabad.',
  },
  {
    dur: 12,
    he: 'העניין הגיע לבית המשפט. ובה\' טבת תשמ"ז פסק השופט: הספרייה שייכת לאגודת חסידי חב"ד!',
    en: 'The case went to court. And on the 5th of Teves, 1987, the judge decided: the library belongs to Agudas Chassidei Chabad!',
  },
  {
    dur: 13,
    he: 'אלפי חסידים רקדו ושמחו ב-770 במשך שבעה ימים. דידן נצח – הניצחון שלנו!',
    en: 'Thousands of Chassidim danced and celebrated at 770 for seven days. Didan Notzach – we have won!',
    title: { he: 'דידן נצח!', en: 'Didan Notzach!' },
  },
  {
    dur: 10,
    he: 'עכשיו תורכם! צאו למסע בעקבות הספרים, אספו אותם ועזרו לשמור עליהם. מוכנים? יוצאים לדרך!',
    en: "Now it's your turn! Set out on the journey of the books, collect them and help take care of them. Ready? Let's go!",
  },
];

export const INTRO_UI = {
  he: { watchIntro: 'צפייה בהקדמה', skip: 'דלג ←', narration: 'קריינות', mapLabels: { lubavitch: 'ליובאוויטש', riga: 'ריגה', otwock: 'אוטווצק', ny: 'ניו יורק', europe: 'אירופה', america: 'אמריקה', ocean: 'האוקיינוס האטלנטי' }, court: 'בית המשפט', dates: ["א' טבת", "ב' טבת", "ג' טבת", "ד' טבת", 'ה\' טבת תשמ"ז'] },
  en: { watchIntro: 'Watch the intro', skip: 'Skip →', narration: 'Narration', mapLabels: { lubavitch: 'Lubavitch', riga: 'Riga', otwock: 'Otwock', ny: 'New York', europe: 'Europe', america: 'America', ocean: 'Atlantic Ocean' }, court: 'COURTHOUSE', dates: ['1 Teves', '2 Teves', '3 Teves', '4 Teves', '5 Teves 5747'] },
};

// Short in-game messages. {need}/{v} = Hebrew volume letter, {n} = volume number.
export const TOASTS = {
  wrongOrder: { he: 'עוד לא! קודם כרך {need}', en: 'Not yet! Volume {n} goes first' },
  loaded: { he: 'כרך {v} עלה לרכבת! 🚂', en: 'Volume {n} is on the train! 🚂' },
  hurry: { he: 'הרכבת עומדת לצאת – מהרו! ⏱', en: 'The train is about to leave – hurry! ⏱' },
  trainWaits: { he: 'הרכבת מחכה לכם – אפשר להמשיך 🙂', en: 'The train will wait for you – keep going 🙂' },
  readingCorner: { he: 'בספרייה יש פינת קריאה של ספרי אדמו"ר הזקן – חפשו את הסטנדר המואר 📖', en: 'There is a reading corner with the Alter Rebbe\'s books – look for the glowing lectern 📖' },
  bonusGo: { he: 'בהצלחה! 3 ספרי בונוס מחכים בראש המגדלים 🧗', en: 'Good luck! 3 bonus books wait on top of the towers 🧗' },
  takeHelm: { he: 'עכשיו להגה! נווטו לאמריקה והתחמקו מהקרחונים ⛵', en: 'Now take the wheel! Steer to America and dodge the icebergs ⛵' },
  iceberg: { he: 'אוי, קרחון! היזהרו 🧊', en: 'Oops, an iceberg! Careful 🧊' },
};

export const CLUES = {
  clock: { icon: '🕰️', he: 'שעון', en: 'clock' },
  armchair: { icon: '🪑', he: 'כורסה אדומה', en: 'red armchair' },
  globe: { icon: '🌍', he: 'גלובוס', en: 'globe' },
  lamp: { icon: '💡', he: 'מנורה', en: 'lamp' },
};
export const CLUE_UI = {
  he: { title: 'מה המצלמה ראתה? 📹', text: 'בצילומים רואים איפה הוסתרו הספרים: ליד', hint: 'חפשו את המקומות האלה במבוך, והביאו כל ספר חזרה למדף בכניסה.' },
  en: { title: 'What did the camera see? 📹', text: 'The footage shows where the books were hidden: next to the', hint: 'Find these places in the maze and bring each book back to the shelf at the entrance.' },
};

export const RHYTHM_UI = {
  he: {
    tap: 'רקדו!', day: 'יום שמחה', of: 'מתוך', perfect: 'מצוין! ⭐', good: 'טוב! 👍', miss: 'כמעט…', now: 'עכשיו!',
    help: 'לחצו "רקדו!" כשהספר נכנס לעיגול הצהוב',
    howTitle: 'איך רוקדים? 💃',
    how: ['ספרים 📖 נוסעים לאורך הפס', 'כשספר נכנס לעיגול הצהוב – לחצו "רקדו!"', 'במחשב אפשר ללחוץ על מקש הרווח'],
    roundDone: (d, h, t) => `יום ${d} הושלם! רקדתם ${h} מתוך ${t} צעדים`,
    nextIn: 'היום הבא מתחיל בעוד',
    startsIn: 'מתחילים בעוד',
  },
  en: {
    tap: 'Dance!', day: 'Day of joy', of: 'of', perfect: 'Perfect! ⭐', good: 'Good! 👍', miss: 'Almost…', now: 'Now!',
    help: 'Tap "Dance!" when a book enters the yellow circle',
    howTitle: 'How to dance 💃',
    how: ['Books 📖 slide along the strip', 'When a book enters the yellow circle – tap "Dance!"', 'On a computer you can press Space'],
    roundDone: (d, h, t) => `Day ${d} done! You danced ${h} of ${t} steps`,
    nextIn: 'Next day starts in',
    startsIn: 'Starting in',
  },
};

// Quest-giver characters. Lines are shown one after another as speech bubbles.
export const DIALOGUE = {
  lubavitch: {
    name: { he: 'ר\' שמואל, תושב העיירה', en: 'Reb Shmuel, a townsman' },
    lines: [
      { he: 'שלום! ברוכים הבאים לליובאוויטש 👋', en: 'Shalom! Welcome to Lubavitch 👋' },
      { he: 'הרוח פיזרה את הספרים של הרביים בכל העיירה.', en: 'The wind scattered the Rebbes\' books all over town.' },
      { he: 'ועוד שלושה נחתו על מגדלי הארגזים – מי שרוצה, יכול לטפס ולקפוץ!', en: 'Three more landed on the crate towers – climb and jump for them, if you like!' },
    ],
  },
  otwock: {
    name: { he: 'הכרטיסן של הרכבת', en: 'The train conductor' },
    lines: [
      { he: 'הרכבת יוצאת בעוד ארבע דקות! 🚂', en: 'The train leaves in four minutes! 🚂' },
      { he: 'הספרן ביקש לטעון את הארגזים לפי הסדר: קודם כרך א, אחר כך ב, ג ו-ד.', en: 'The librarian asked to load the crates in order: volume 1 first, then 2, 3 and 4.' },
      { he: 'היונה הלבנה תראה לכם איזה ארגז הבא בתור.', en: 'The white dove will show you which crate is next.' },
    ],
  },
  ship: {
    name: { he: 'רב החובל', en: 'The captain' },
    lines: [
      { he: 'אהוי! הים סוער היום 🌊', en: 'Ahoy! The sea is rough today 🌊' },
      { he: 'דחפו את הארגזים אל הפתח הירוק לפני שיחליקו למים.', en: 'Push the crates into the green hatch before they slide into the water.' },
      { he: 'ואחר כך – אתם על ההגה. היזהרו מהקרחונים!', en: 'And then – you\'re at the wheel. Watch out for icebergs!' },
    ],
  },
  770: {
    name: { he: 'הספרן', en: 'The librarian' },
    lines: [
      { he: 'שמח שבאתם! ספרים נעלמים לי מהספרייה 😟', en: 'So glad you came! Books keep disappearing from my library 😟' },
      { he: 'התקנו מצלמה נסתרת אי שם בין המדפים. מצאו אותה ותראו מה צילמה.', en: 'We set up a hidden camera somewhere among the shelves. Find it and see what it filmed.' },
      { he: 'הספרייה בפנים – הכניסה בדלת של 770.', en: 'The library is inside – go in through the door of 770.' },
    ],
  },
  celebration: {
    name: { he: 'חסיד שמח', en: 'A joyful chassid' },
    lines: [
      { he: 'שמעתם? השופט פסק – דידן נצח! 🎉', en: 'Did you hear? The judge ruled – Didan Notzach! 🎉' },
      { he: 'בואו לרקוד איתנו! היכנסו לעיגול הוורוד באמצע.', en: 'Come dance with us! Step into the pink circle in the middle.' },
      { he: 'לחצו בקצב המוזיקה – שבעה סבבים, כמו שבעת ימי השמחה.', en: 'Tap to the beat of the music – seven rounds, like the seven days of joy.' },
    ],
  },
};

// Heroes unlocked by total stars.
export const HEROES = [
  { id: 'boy', icon: '👦', stars: 0, name: { he: 'ילד', en: 'Boy' } },
  { id: 'girl', icon: '👧', stars: 0, name: { he: 'ילדה', en: 'Girl' } },
  { id: 'boy2', icon: '🧒', stars: 4, name: { he: 'יוסי', en: 'Yossi' } },
  { id: 'girl2', icon: '👩‍🦰', stars: 7, name: { he: 'חנה', en: 'Chana' } },
  { id: 'chassid', icon: '🎩', stars: 11, name: { he: 'החסיד', en: 'The Chassid' } },
];

// Powers unlocked by finishing chapters.
export const POWERS = [
  { id: 'doubleJump', after: 'lubavitch', icon: '🦘', name: { he: 'קפיצה כפולה', en: 'Double jump' }, text: { he: 'לחצו קפיצה שוב באוויר!', en: 'Press jump again in the air!' } },
  { id: 'runner', after: 'otwock', icon: '👟', name: { he: 'נעלי ריצה', en: 'Running shoes' }, text: { he: 'עכשיו אתם רצים מהר יותר.', en: 'Now you run faster.' } },
];

// Reading corner in the 770 library: the Alter Rebbe's books, with a link to learn from one.
// Links open outside the game (in the browser). More books: add entries with their url.
export const READING_CORNER = {
  he: {
    title: 'פינת הקריאה – ספרי אדמו"ר הזקן',
    intro: 'אדמו"ר הזקן, רבי שניאור זלמן מליאדי, הוא מייסד חסידות חב"ד. הוא כתב את ספר התניא ואת השולחן ערוך של הרב, ואמר מאמרי חסידות רבים. הספרים האלה הם חלק מהספרייה ששמרנו עליה.',
    learn: '🌐 הספר המלא (HebrewBooks)',
    read: '📖 לקרוא בספר כאן',
    readerHint: 'הקישו על העמוד להגדלה · החליקו או השתמשו בחצים לדפדוף',
    readerEnd: 'המשך הספר – בספר המלא באתר HebrewBooks',
    close: 'סגירה',
    prev: 'הקודם',
    next: 'הבא',
    note: 'בתוך המשחק: השער, פתח דבר ו-16 העמודים הראשונים. הספר המלא נפתח בדפדפן.',
    back: 'חזרה לספרייה',
    books: [
      { title: 'מאמרי אדמו"ר הזקן – הקצרים', desc: 'מאמרי חסידות קצרים שאמר אדמו"ר הזקן. הוצאת קה"ת, ברוקלין.', url: 'https://hebrewbooks.org/33086' },
    ],
    shelf: ['תניא', 'שולחן ערוך הרב', 'תורה אור', 'לקוטי תורה'],
    shelfLabel: 'עוד ספרי אדמו"ר הזקן בארון:',
  },
  en: {
    title: 'Reading corner – the Alter Rebbe\'s books',
    intro: 'The Alter Rebbe, Rabbi Schneur Zalman of Liadi, founded Chabad Chassidus. He wrote the Tanya and the Shulchan Aruch HaRav, and taught many Chassidic discourses. These books are part of the library we kept safe.',
    learn: '🌐 The full sefer (HebrewBooks)',
    read: '📖 Read the sefer here',
    readerHint: 'Tap the page to zoom · swipe or use the arrows to turn pages',
    readerEnd: 'The rest of the sefer – in the full book on HebrewBooks',
    close: 'Close',
    prev: 'Previous',
    next: 'Next',
    note: 'In the game: the title page, the foreword and the first 16 pages. The full sefer opens in the browser.',
    back: 'Back to the library',
    books: [
      { title: 'Maamarei Admur HaZaken – HaKetzarim', desc: 'Short Chassidic discourses of the Alter Rebbe. Kehot, Brooklyn.', url: 'https://hebrewbooks.org/33086' },
    ],
    shelf: ['Tanya', 'Shulchan Aruch HaRav', 'Torah Or', 'Likkutei Torah'],
    shelfLabel: 'More of the Alter Rebbe\'s books in the case:',
  },
};

// About / credits (free game; voices need attribution on the ElevenLabs free plan)
export const ABOUT_UI = {
  he: {
    title: 'אודות המשחק',
    free: 'המשחק חינמי לכולם, לזכות ה\' טבת – דידן נצח. מבוסס על הערך "פרשת הספרים" בחב"דפדיה.',
    credits: [
      'קריינות וקולות הדמויות: ElevenLabs (elevenlabs.io)',
      'הניגון "דידן נצח": ניגון חב"ד, לחן: חסידות חב"ד',
      'דמויות האנשים: מבוססות על נתוני MakeHuman / MPFB2 (רישיון CC0)',
      'מודלים תלת-ממדיים: Kenney ו-Quaternius (רישיון CC0)',
      'גופנים: Heebo, Frank Ruhl Libre, Suez One, Amatic SC (רישיון SIL OFL)',
      'מנועים: three.js, Jolt Physics, Recast Navigation, meshoptimizer, FastNoiseLite',
    ],
  },
  en: {
    title: 'About the game',
    free: 'This game is free for everyone, in honour of 5 Teves – Didan Notzach. Based on the Chabadpedia article on the library case.',
    credits: [
      'Narration and character voices: ElevenLabs (elevenlabs.io)',
      'The niggun "Didan Notzach": a traditional Chabad melody',
      'People: built from MakeHuman / MPFB2 data (CC0)',
      '3D models: Kenney and Quaternius (CC0)',
      'Fonts: Heebo, Frank Ruhl Libre, Suez One, Amatic SC (SIL OFL)',
      'Engines: three.js, Jolt Physics, Recast Navigation, meshoptimizer, FastNoiseLite',
    ],
  },
};

export const EXTRA_UI = {
  he: { album: 'אלבום הקלפים', cards: 'קלפים', locked: 'נעול', needStars: 'צריך {n} ⭐', newPower: 'כוח חדש!', powers: 'הכוחות שלי', back: 'חזרה' },
  en: { album: 'Card album', cards: 'Cards', locked: 'Locked', needStars: 'Needs {n} ⭐', newPower: 'New power!', powers: 'My powers', back: 'Back' },
};

export const STORE_UI = {
  he: {
    full: 'גרסה מלאה',
    fullBadge: '💎 גרסה מלאה',
    demoDone: 'אהבתם את פרק 1? המסע ממשיך!',
    pitch: 'בגרסה המלאה: 4 פרקים נוספים – אוטווצק והרכבת, ההפלגה בין הקרחונים, מבוך הספרייה ב-770, ריקודי דידן נצח – וגם החידון, החנות "בית מלא ספרים" ותעודת שומר הספרים.',
    family: 'למשפחה',
    familyNote: 'תשלום חד-פעמי · לכל הילדים בבית',
    institution: 'למוסד',
    institutionNote: 'לשנה · בית ספר, בית חב"ד, קייטנה, תנועת נוער',
    buy: 'לרכישה',
    contact: 'לרכישה פנו אל:',
    noContact: 'פרטי הרכישה יפורסמו בקרוב.',
    haveCode: 'יש לכם קוד?',
    codePlaceholder: 'SEF-XXXXX-XXXXX',
    orgPlaceholder: 'שם המוסד (יופיע במשחק)',
    activate: 'הפעלה',
    ok: 'הגרסה המלאה נפתחה! 🎉',
    errFormat: 'הקוד צריך להיראות כך: SEF-XXXXX-XXXXX',
    errInvalid: 'הקוד לא תקין. בדקו שהוקלד נכון.',
    errExpired: 'תוקף הרישיון הסתיים ב-{d}. לחידוש פנו אלינו.',
    errOrg: 'נא לכתוב את שם המוסד',
    licensedFamily: 'גרסה מלאה · משפחתית',
    licensedOrg: 'ברישיון ל: {org} · עד {d}',
    back: 'חזרה',
    perYear: 'לשנה',
  },
  en: {
    full: 'Full version',
    fullBadge: '💎 Full version',
    demoDone: 'Enjoyed chapter 1? The journey continues!',
    pitch: 'The full version has 4 more chapters – Otwock and the train, the voyage between icebergs, the library maze at 770, the Didan Notzach dancing – plus the quiz, the "Home Full of Books" shop and the Guardian of the Books certificate.',
    family: 'For a family',
    familyNote: 'One-time payment · for all the kids at home',
    institution: 'For an institution',
    institutionNote: 'Per year · school, Chabad House, camp, youth group',
    buy: 'Buy',
    contact: 'To buy, contact:',
    noContact: 'Purchase details coming soon.',
    haveCode: 'Have a code?',
    codePlaceholder: 'SEF-XXXXX-XXXXX',
    orgPlaceholder: 'Institution name (shown in the game)',
    activate: 'Activate',
    ok: 'The full version is unlocked! 🎉',
    errFormat: 'Codes look like this: SEF-XXXXX-XXXXX',
    errInvalid: 'This code is not valid. Check that it was typed correctly.',
    errExpired: 'This licence expired on {d}. Contact us to renew.',
    errOrg: 'Please enter the institution name',
    licensedFamily: 'Full version · family',
    licensedOrg: 'Licensed to: {org} · until {d}',
    back: 'Back',
    perYear: 'per year',
  },
};

export const FUNNEL_UI = {
  he: {
    tagline: 'מסע של ספרייה אחת – מליובאוויטש ועד 770',
    playNow: 'שחקו עכשיו',
    continue: 'המשיכו את המסע',
    story: '🎬 הסיפור',
    map: '🗺️ מפה',
    hintTouch: 'גררו את העיגול כדי ללכת ⬇',
    hintKeys: 'חיצים / WASD – הליכה · רווח – קפיצה',
    dove: 'היונה תראה לך את הדרך',
    score: 'ניקוד',
    combo: 'רצף',
    share: 'שתפו',
    shared: 'הקישור הועתק – שלחו לחברים!',
    shareText: 'השגתי {stars} במסע הספרים – משחק על ספריית חב"ד! נסו גם אתם:',
    teaserTitle: 'רוצים לדעת למה הספרים נדדו?',
    teaserText: 'צפו בסיפור של ה\' טבת – דקה וחצי.',
    watch: 'לצפייה בסיפור',
    loadingHook: 'מכינים את העיירה…',
  },
  en: {
    tagline: 'The journey of one library – from Lubavitch to 770',
    playNow: 'Play now',
    continue: 'Continue the journey',
    story: '🎬 The story',
    map: '🗺️ Map',
    hintTouch: 'Drag the circle to walk ⬇',
    hintKeys: 'Arrows / WASD – walk · Space – jump',
    dove: 'The dove will show you the way',
    score: 'Score',
    combo: 'Combo',
    share: 'Share',
    shared: 'Link copied – send it to your friends!',
    shareText: 'I got {stars} in the Journey of the Books – a game about the Chabad library! Try it:',
    teaserTitle: 'Want to know why the books travelled?',
    teaserText: 'Watch the story of Hey Teves – a minute and a half.',
    watch: 'Watch the story',
    loadingHook: 'Preparing the town…',
  },
};

// How numbers in the narration are spoken (captions keep the digits).
export const SPOKEN = {
  // 'הרביים' / 'הרבי' are said with an e-sound (Rebbe), not 'harabbi': vocalized so the voice reads them right
  // 'דידן נצח' is said 'Didan Notzach' (the vav with a holam), not 'nitzach'
  he: [['דידן נצח', 'דִּידָן נוֹצַח'], ['הרביים', 'הָרֵבִּיִּים'], ['הרבי', 'הָרֵבִּי'], ['770', 'שבע מאות ושבעים'], ['תשמ"ה', 'תשמ״ה'], ['תשמ"ז', 'תשמ״ז']],
  en: [['770', 'seven-seventy'], ['1985', 'nineteen eighty-five'], ['1987', 'nineteen eighty-seven']],
};
export const toSpoken = (text, lang) => (SPOKEN[lang] || []).reduce((t, [a, b]) => t.split(a).join(b), text);

export const BONUS_UI = {
  he: { missedTitle: 'עובדות שהיו במגדלים', climb: '🧗 לטפס על המגדלים (בונוס)', bonusDone: 'כל ספרי הבונוס אצלכם! ⭐⭐⭐', bonus: 'בונוס' },
  en: { missedTitle: 'Facts that were up on the towers', climb: '🧗 Climb the towers (bonus)', bonusDone: 'You have every bonus book! ⭐⭐⭐', bonus: 'Bonus' },
};
