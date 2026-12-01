## Texts for the Otwock chapter (Hebrew + English). Facts come from the Chabadpedia article
## "פרשת הספרים", same wording as the web game (src/game/seforim/content.js).
class_name Content

const TITLE := {"he": "ריגה ואוטווצק", "en": "Riga & Otwock"}
const STORY := {
	"he": "הרבי הריי\"צ בנה ספרייה חדשה ולקח אותה איתו לריגה ולאוטווצק שבפולין. המלחמה מתקרבת – אספו את הספרים, ודחפו את הארגזים לרכבת לפי סדר הכרכים!",
	"en": "The Rebbe Rayatz built a new library and took it with him to Riga and to Otwock in Poland. The war is coming – gather the books, and push the crates onto the train in volume order!",
}
const FACTS := [
	{"he": "בשנת תרפ\"ד החל הרבי הריי\"צ לאסוף ספרים לספרייה חדשה.", "en": "In 5684 (1924) the Rebbe Rayatz began gathering books for a new library."},
	{"he": "יסודה של הספרייה החדשה היה אוסף של כ-5,000 ספרים.", "en": "The new library started with a collection of about 5,000 books."},
	{"he": "אחרי גאולת י\"ב-י\"ג תמוז יצא הרבי מרוסיה, והוציא איתו גם את הספרייה – לריגה.", "en": "After the liberation of 12-13 Tammuz the Rebbe left Russia and took the library with him – to Riga."},
	{"he": "בהמשך עברה הספרייה יחד עם הרבי לעיר אוטווצק שבפולין.", "en": "Later the library moved with the Rebbe to the town of Otwock in Poland."},
	{"he": "כשפרצה מלחמת העולם השנייה נארזו הספרים בכ-110 ארגזים ונשארו באוטווצק.", "en": "When World War Two broke out, the books were packed into about 110 crates and stayed in Otwock."},
]
const UI := {
	"he": {
		"books": "ספרים", "crates": "ארגזים ברכבת", "next": "הבא", "did_you_know": "הידעת?",
		"press": "לחצו Enter להמשך", "start": "לחצו Enter כדי להתחיל",
		"controls": "WASD / חיצים – הליכה · רווח – קפיצה · Shift – ריצה · גרירת עכבר – מצלמה · L – English",
		"wrong": "עוד לא! קודם כרך %s", "loaded": "כרך %s עלה לרכבת! 🚂",
		"done": "הפרק הושלם! 🎉", "done_sub": "הספרייה בדרך – כל הכבוד!", "time": "זמן",
	},
	"en": {
		"books": "Books", "crates": "Crates on the train", "next": "next", "did_you_know": "Did you know?",
		"press": "Press Enter to continue", "start": "Press Enter to start",
		"controls": "WASD / arrows – walk · Space – jump · Shift – run · drag mouse – camera · L – עברית",
		"wrong": "Not yet! Volume %s goes first", "loaded": "Volume %s is on the train! 🚂",
		"done": "Chapter complete! 🎉", "done_sub": "The library is on its way – well done!", "time": "Time",
	},
}
const VOLUMES := ["א", "ב", "ג", "ד"]
