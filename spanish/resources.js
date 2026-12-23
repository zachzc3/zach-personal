/* Spanish by topic: learning resources, checked Dec 23, 2026. */
(function(){
const yt = q => "https://www.youtube.com/results?search_query=" + encodeURIComponent(q);
window.RESOURCES = [
{
  title: "Watch games in Spanish",
  intro: "Game broadcasts are the best comprehensible input you have: you already know what happened, so the words land.",
  items: [
    {name: "Sunday Night Football in Spanish", url: "https://www.telemundo.com/deportes/nfl/nfl-2026-todos-los-sunday-night-football-que-podras-ver-en-espanol-rcna596297", tag: "TV / Peacock", text: "Telemundo, Universo and Peacock carry NFL games in Spanish this season, and TeleXitos shows more Sunday night games. Telemundo's own list, 2026 season."},
    {name: "Super Bowl LXI in Spanish, twice", url: "https://corporate.televisaunivision.com/press/2026/05/12/espn-and-televisaunivision-enter-agreement-to-provide-an-additional-spanish-language-telecast-for-super-bowl-lxi/", tag: "Feb 2027", text: "ESPN Deportes and Univision will each air their own Spanish broadcast of the February 2027 Super Bowl, with different announcers. Pick one and keep this page open."},
    {name: "ESPN Deportes: la tazoniza", url: "https://espndeportes.espn.com/futbol-americano/ncaaf/nota/_/id/16809327/college-football-playoff-anuncian-calendario-cfp-y-tazoniza", tag: "Bowls and CFP", text: "Spanish-language bowl and playoff coverage. Reading their game stories after you watch is great practice. The Fiesta Bowl quarterfinal is Dec 30 in Glendale."},
    {name: "Second audio (SAP) button", url: "", tag: "Tip", text: "Many U.S. sports broadcasts have a Spanish track on the TV's second audio setting. Worth checking in the audio menu before kickoff."},
    {name: "Telemundo Deportes on YouTube", url: yt("Telemundo Deportes"), tag: "Free", text: "Short Spanish highlights for NFL and soccer. Rewatch a play you just saw in English."},
    {name: "ESPN Deportes on YouTube", url: yt("ESPN Deportes NFL"), tag: "Free", text: "Analysis shows and highlights, talked through at native speed."}
  ]
},
{
  title: "Apps that beat Duolingo",
  intro: "Duolingo is fine for a streak. These do more for listening, speaking and remembering.",
  items: [
    {name: "Dreaming Spanish", url: "https://www.dreaming.com/", tag: "Free + premium", text: "Video lessons sorted by level, built for comprehensible input. Your August plan started here. The iOS app is called Dreaming."},
    {name: "Language Transfer: Complete Spanish", url: "https://www.languagetransfer.org/courses", tag: "Free", text: "Audio course that teaches you to build sentences yourself. Great for the drive or the gym, and good for heritage learners who understand more than they can say."},
    {name: "Language Reactor", url: "https://www.languagereactor.com/", tag: "Free + Pro", text: "Chrome extension that puts Spanish and English subtitles together on Netflix and YouTube, with click-to-translate and saved words."},
    {name: "Anki", url: "https://apps.ankiweb.net/", tag: "Free (iPhone app paid)", text: "Spaced repetition flashcards. Feed it the words you save on this page and it shows each one right before you'd forget it."},
    {name: "Clozemaster", url: "https://www.clozemaster.com/", tag: "Free + Pro", text: "Fill in the missing word in real sentences. Good next step once single words feel easy."},
    {name: "italki", url: "https://www.italki.com/", tag: "Paid per lesson", text: "One-on-one tutors. Your August plan named it for speaking practice: one 30-minute chat a week about the game you watched works well."},
    {name: "Pimsleur", url: "https://www.pimsleur.com/learn-spanish-latin-american/", tag: "Paid", text: "Audio lessons where you answer out loud. Builds the speaking habit that watching alone can't."}
  ]
},
{
  title: "Spanish YouTube to swap in",
  intro: "From your August watchlist, matched to what you already watch in English. Easiest first.",
  items: [
    {name: "Dreaming Spanish", url: yt("Dreaming Spanish superbeginner"), tag: "Start here", text: "Superbeginner and beginner videos, no subtitles needed."},
    {name: "Easy Spanish", url: yt("Easy Spanish street interviews"), tag: "Beginner+", text: "Street interviews with Spanish and English subtitles."},
    {name: "Español con Juan", url: yt("Español con Juan"), tag: "Beginner+", text: "Stories and movie talk from a former professor."},
    {name: "Spanish con Daniela", url: yt("Spanish con Daniela"), tag: "Beginner", text: "Latin American Spanish, daily life topics."},
    {name: "Dr. Fútbol", url: yt("Dr. Fútbol"), tag: "Sports", text: "Clear soccer tactics breakdowns. Good first sports channel."},
    {name: "Mundo Maldini", url: yt("Mundo Maldini"), tag: "Sports", text: "Soccer history and big-match stories."},
    {name: "Academia Play", url: yt("Academia Play historia"), tag: "History", text: "Animated history, the closest match to Simple History."},
    {name: "Historia en 10'", url: yt("Historia en 10 minutos"), tag: "History", text: "Ten-minute history explainers with maps."},
    {name: "Paulettee", url: yt("Paulettee"), tag: "True crime, hard", text: "Narrated mysteries at native speed. Save for later."}
  ]
},
{
  title: "Podcasts for the car",
  intro: "Same habit, new language: swap these into your English podcast slots.",
  items: [
    {name: "True Crime en Español", url: "https://podcasts.apple.com/us/search?term=" + encodeURIComponent("True Crime en Español"), tag: "True crime", text: "Storytelling true crime."},
    {name: "La Huella del Crimen", url: "https://podcasts.apple.com/us/search?term=" + encodeURIComponent("La Huella del Crimen"), tag: "True crime", text: "Case-by-case crime stories from Spain."},
    {name: "El Orden Mundial", url: yt("El Orden Mundial"), tag: "Geopolitics", text: "Map-heavy explainers, like RealLifeLore."},
    {name: "VisualPolitik", url: yt("VisualPolitik"), tag: "Geopolitics", text: "Economics and politics explainers."}
  ]
},
{
  title: "Watch your own shows in Spanish",
  intro: "No new content needed. Change the settings on what you already watch.",
  items: [
    {name: "Spanish audio, Spanish subtitles", url: "", tag: "Netflix, Max, Disney+", text: "Many titles have a Spanish track. Start with a show you've already seen, so you know the story and can follow the words."},
    {name: "Two subtitles at once", url: "https://www.languagereactor.com/", tag: "Computer", text: "Language Reactor shows Spanish and English lines together, then lets you hide the English when you're ready."},
    {name: "YouTube auto-subtitles", url: "", tag: "Free", text: "On Spanish videos, turn on Spanish captions instead of English. Reading what you hear doubles what sticks."},
    {name: "Phone in Spanish", url: "", tag: "Daily", text: "Your August plan suggested switching your phone's language once basics feel comfortable. Menus become free vocab practice."}
  ]
}
];
})();
