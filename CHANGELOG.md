# Changelog

## [4.10.5] - 2027-01-02
### Changed
- A subtitle file without any subtitles in it is refused with a clear message, instead of being kept
- When YouTube cannot be reached, adding a channel for a child says so, instead of saying that there is no such channel

### Fixed
- A subtitle file of your own works in every usual kind of writing, such as older Windows files and UTF-16, and with times without hours. Films show such lines now as well
- A new playlist made from a video gets that video at once, also on a slow connection
- Restarting UnTube from its page, or restoring a backup, left a running conversion going on by itself
- What is left of an interrupted download is no longer taken for the video
- A conversion that was stopped after four hours is no longer written down as an error
- When two checks for new videos failed one after the other, the channels of the first one lost their early retry
- Checking a paused channel by hand was dropped when a check of everything was waiting too
- The message about a failed update of the library named the wrong version to go back to

## [4.10.4] - 2027-01-02
### Added
- A small live log of converting, in the section Converting: what converts each video, how fast it goes, and in red what went wrong and why
- On a phone an arrow back on a channel, a playlist, Rejected and everything of a channel
- The admin pages have a search box on a phone as well

### Changed
- The graph of an NVIDIA card shows its encoder and its decoder, and short bursts of work too. An AMD card that tells about its video part shows that part
- Below the graph it says what converts at this moment: the card, the processor or nothing
- The log says for each conversion whether the graphics card or the processor does it. Leaving a video is no longer written down as an error
- On a phone, buttons and switches of tags, rules, playlists and the channels of a child stay beside what they belong to, in Dutch too

### Fixed
- A graphics card that could not convert a video once, for example because it was full at that moment, was not used for that video again until UnTube started anew
- A film could stop with an error when the graphics card refused after a jump. The processor goes on now
- On an upright iPad the tabs of Cinema were gone
- With the colours of the videos on, a new colour could flash for a moment before it faded in

## [4.10.3] - 2027-01-01
### Added
- Minutes for games can be taken back on their own, without resetting the day of a child

### Changed
- On an iPhone a video stays in full screen when you turn the phone upright, until you leave it with the button

### Fixed
- A hand that rests on the screen no longer stands in the way of the finger that plays a game
- On an iPhone something black or white no longer flashes along the top of a video when you turn the phone back
- After the last level of a game it says that all levels are done, instead of showing a level that does not exist

## [4.10.0] - 2027-01-01
### Added
- Minutes for games alone: when the watching time of a child is over you can still give it time to play. They take nothing from the watching time and end with the day. A question for more time can be answered with them as well
- A child can leave a game and go on later where it was, also on another device. The card of that game shows it, and picking a level begins it anew
- The child chooses the picture of a puzzle, out of four

### Changed
- "From level" takes the place of "I choose" on the page of a child: you say from which level a game goes on, for each game or for all at once, and the levels grow from there
- Choosing pictures for the puzzle shows large, whole pictures, twelve at a time, with the chosen ones first
- On an iPad with UnTube on the home screen the bar with the clock is black while a video is in full screen, and has its own colour again after that
- On such an iPad the page is no longer loaded anew after each video of a child, and the black room above the picture is gone

### Fixed
- On an iPad a menu or a window could leave a blurred, glowing bar along the top until UnTube was opened again
- In Sorting waste the thing under the finger stayed behind when it came from the belt
- In Drawing the hand that helps could point beside the right place

## [4.9.0] - 2027-01-01
### Added
- The quality you choose in the player goes along to the next video, film or episode, until you close UnTube. "Automatic" in the same menu goes back to your settings
- Settings → Playback: the best quality on Wi-Fi and the best one on mobile data. An iPhone or iPad does not tell which network it is on, so there UnTube goes by the address and can be wrong; you can say that a network is Wi-Fi. "Automatic quality" turns it all off, and then only what you choose counts
- A locked phone shows the name and the picture of a film, an episode and what a child watches as well

### Changed
- On an iPad the pages of a child away from the videos are sheets below the bar behind the clock, so that bar looks the same everywhere
- With the colours of the videos on, the large panel of Expressive follows them as well
- A new version of UnTube waits until a child is done with a game, a question or a present
- A message that can not be delivered goes again a little later, and the dashboard and Settings say it when your ntfy server or webhook does not take them
- Channels that come in from Google Takeout get their picture at the first check, and their name too when the file does not have it
- The log of all requests inside the container begins anew once it is large

### Fixed
- The picture on a locked phone could disappear: it goes along as a whole now, so that a phone that sleeps has nothing left to get
- The list of people could give an error when somebody was added at that moment
- Turning an iPhone showed a blur and flashes along the top
- On an iPhone held upright a film or an episode had a black bar on either side
- "It's you?" went wrong with authentik the second time, most of all with a passkey
- In Kids a video could close by itself when it was opened shortly after another one, and playing it again right at its end sent the child back to the start
- Pictures in the games had the wrong size after the screen was turned, and a menu hung in the wrong place
- A paused video began to play when its quality was changed, or when it had to be converted
- While watching together, dragging along the line made everybody jump with every bit of it
- One channel that failed could stop the check of those after it. The page of a channel now shows the real reason, and a channel with only Shorts or only live videos is not called unavailable any more
- Subtitles inside a film stayed the old ones when its file was replaced
- "Mark as deleted" is refused while the disk with the downloads is not there
- A wrong file to restore from, or a playlist that YouTube refuses, gave an error without a reason
- After a lost connection it took up to half a minute before the page was back
- "Now playing" on the dashboard had no picture of a video that is gone from YouTube

## [4.8.1] - 2026-12-31
### Added
- Correct a film or series: the number or the link of its page on themoviedb.org works too, next to its title
- UnTube reads the number of themoviedb.org in a folder's name, as Plex, Jellyfin and Emby want it: `Harbour (2021) {tmdb-12}`, `[tmdbid-12]` or `[tmdbid=12]`

### Fixed
- Several series with the same name in one folder became one, and of the episodes with the same number only one was left. Each is a series of its own now, also inside a folder such as `Crime`. After the next check they are apart; how far everybody is, playlists, subtitles moved by hand and what a child may see move along
- What themoviedb.org marks as for adults was never found. When an admin looks for it by hand it comes last, marked and without its poster; UnTube never picks one by itself
- A folder with several years, such as `Harbour (1963-1989)`, gave the series a wrong name and the last year instead of the first
- A series whose folder says a year too early could be taken for a programme about it

## [4.8.0] - 2026-12-31
### Added
- Dinosaurs: after every level a short film about one of them. It walks in, and three things about it are shown and read aloud: how long it was, what its horns or its claw were for. A button goes on at once
- Eight more dinosaurs, fifteen in all: Iguanodon, Diplodocus, Carnotaurus, Styracosaurus, Pachycephalosaurus, Therizinosaurus, Dilophosaurus and Compsognathus. The next level brings those a child has not seen for the longest time, and so do the films
- Planets: the same kind of film after every level, with real photos of NASA: how many Earths fit in Jupiter, what the rings of Saturn are made of, why Neptune needs 165 years for one round
- Films and series show small pictures while you look for a moment, as videos already did. They are made the first time somebody watches a film, a few within seconds and the rest behind it, and are kept for everybody
- How busy the graphics card is, live: on the dashboard while it converts, and under Admin → System. One line for all of it, one for what UnTube takes. NVIDIA only tells the first

### Changed
- Pictures of videos load much lighter: about a tenth of the size in lists, only what comes near, and they stay on the device for a week instead of coming in again each time UnTube is opened. That last needs an https address
- Dinosaurs shows real pictures and skeletons instead of drawings, with the official names. The makers stand in THIRD-PARTY.md. What stands at the top at the end of a level is read aloud before the party
- More variation in the first levels of every game for Kids: no two of the same kind after each other, and what makes a game hard follows the child
- The dashboard says "direct play" for what is not converted

### Fixed
- On a slow line pictures stood there half, or not at all. Now a place keeps its colour until its picture is whole, and what broke off is asked for again
- A child's own figure lost its hat, mouth and toy in the profile when the child came in by the login screen
- The dashboard said that the processor converted a video of YouTube, also when the graphics card did
- On the page "Who’s watching?" in light Expressive every face had a white edge

## [4.7.0] - 2026-12-31
### Added
- Watch together: "Together" below a video, a film or an episode asks people of your UnTube to watch along, or makes a link for somebody without it, with a password if you like. Everybody sees the same moment, and can pause and jump unless you switch that off. Volume, subtitles and quality are up to each person. Open another video and everybody comes along; stop, or close the page, and it is over, the link too
- An admin can switch the links for people without UnTube off under Admin → System. UnTube says it when a page to sign in, before UnTube, stops them
- Convert with: under Admin → System an admin chooses what converts videos and films, a graphics card of NVIDIA, Intel or AMD, or the processor. "Automatic" takes the best one that works
- The graphics cards of the server stand there too: which ones UnTube supports, which are ready, and what is missing when one can not be used yet
- The graphics card also converts the videos of YouTube, for example when somebody away from home watches in a smaller size. That was always work for the processor, and takes much less of it now
- Graphics cards of NVIDIA (NVENC) and AMD (VAAPI) convert, next to those of Intel. The README tells how to give one to UnTube, and the template for Unraid has the variables for NVIDIA. With thanks to whoever tries them: there was only a chip of Intel to try it on
- Browsing a channel shows its Shorts in a row above the videos, with a switch to hide them, and "Load more" for both, without an end at 200
- Skip Shorts for one channel, for yourself and for a child, while an admin does not skip them for everybody
- Cinema for members: an admin gives it to somebody under People. Everybody has what they watched themselves, and a member who looks after a child sees what that child was given

### Fixed
- With "Skip Shorts" off no Short ever came, because YouTube keeps them on a page of their own. They come now, also after "Check now" (#4)
- On a server where only a group such as "render" may use the graphics chip, UnTube could not use it when PUID was set
- A video of YouTube in HDR was converted to a kind of picture that most tablets and phones can not play, in washed out colours
- The long name of a film or an episode began below the arrow back instead of beside it
- Kids on some iPads: the strip behind the clock was coloured instead of black while a child watched
- Kids on a phone: on the page where a child makes its own figure, "For grown-ups" lay partly below the screen
- The buttons under a video stand in even rows on a tablet, and none is alone on a row any more

## [4.6.1] - 2026-12-29
### Added
- Planets and Dinosaurs: the voice says which planet or dinosaur it is once a child got it right, "This is Mars", "Long-neck", in English and Dutch. The switch "Read aloud" and the loudspeaker in the game turn it off

### Changed
- Dinosaurs have names a small child can say: Three-horn, Long-neck, Club-tail, Raptor, Sail-back. Where there is room, the real name stands below it in small letters. T. rex and Stegosaurus stay as they are

### Removed
- Parasaurolophus is no longer in the game: its name was too hard

## [4.6.0] - 2026-12-28
### Added
- Three games more for Kids, which makes twenty-nine, each with 60 levels, in English and Dutch
  - Planets: what each looks like, their row from the sun, what is special about each, flying a rocket to them, and which is large or small. At the end they all go round the sun
  - Dinosaurs: brush them free from the sand, find what is missing, what they eat, whose little one is in the egg and whose bones they are, and dig up a skeleton that comes to life. Each has a voice of its own: growls of alligators, an elephant that rumbles, a horn for Parasaurolophus, and little ones that chirp
  - Baby: the bottle and a burp, a clean nappy, a bath, what it cries for, porridge, and a song to go to sleep
- Puzzle: choose the videos of which a child gets the picture, on its Games page. Every level then shows one of them, by turns
- Sounds in the games: the beep of the till, scissors, water, a hair dryer, brushes, a knife, coins and much more, for as long as a child works with them
- A festive tune when a level is done, another one each time
- Who is in a game says something now and then: animals bark, meow or quack, the others call softly like a child: "yay", "hehe", "woohoo"
- A switch "Sounds" for each child, and the loudspeaker in a game, which a child can use itself, turns off everything there is to hear
- Cooking: six dishes more. Ice cream, a burger, a smoothie, cookies, pancakes and skewers, each made in its own way: scooping, flipping, mixing, pressing out, decorating, pouring and threading
- Cooking: the friend who asked for it eats with a sound that fits, and then burps, says "mmm" or "yummy", in turns
- Kids: a hat, a mouth and a toy for one's own figure. A tap makes it jump, dance, laugh, spin or wave, two quick taps or holding it tickle it, and what it holds plays along
- Android, in the browser: UnTube fills the screen from the first tap after signing in, in the feed, Cinema and the Kids profile. As an app on the home screen also where one picks who is watching. A switch under Settings, Appearance turns it off for that device
### Changed
- Animal care is now Animal doctor: besides brushing, washing and feeding a child listens to the heart, takes the temperature, gives medicine and ear drops, cleans a sore, looks at an X-ray and puts on a bandage
- iPad: a video in full screen fills the screen for real, so the bar with the clock and the wifi goes away. A swipe down leaves it, as iPadOS wants it
- Cooking: from level 11 on a tap is not enough any more: a child really cuts, pours, holds and brings the food to the mouth
### Fixed
- The buttons under a video no longer make the page wider than an iPad, which let one drag it sideways, most of all in Dutch; with the iPad on its side they ran on under the list beside the video
- Getting dressed: the photo only asks for clothes a child can see in it. Socks under shoes could not be seen, so it could not be done right
- Cooking: a slice of pizza stays under the finger that takes it
- Dentist, Hairdresser, Animal doctor and Washing: Safari cut off most of the tool one holds in the hand, now one sees all of it. Who one works on no longer gets smaller under the finger
- Android, in the browser: turning the phone fills the whole screen again, without the bars of the browser

## [4.5.1] - 2026-12-28
### Added
- Eight games for Kids, which makes twenty-six, each with 60 levels, in English and Dutch
  - Getting dressed: an animal gets dressed for the weather behind the window. Later in an order that works (socks before shoes), without what does not suit the weather, for two at a time, and just like a photo
  - Differences: find what is not the same in two pictures. From level 41 it is one picture, and something changes behind a curtain
  - Waste: into the bin that eats it. Later one takes things apart first, and it comes along on a belt. In English the bins have the colours of most countries, in Dutch those of Belgium
  - Adding up: with things to count, with dots, and with digits only. From level 30 a child writes the answer itself
  - Shop: get what is on the list, later so many of each. From level 21 a child pays by counting coins, and from 31 the prices are added up
  - Dentist: brush and rinse the teeth of an animal, take out what is stuck, drill and fill a hole, find the tooth that fits, and finish the colours of a brace
  - Hairdresser: comb, cut, wash, blow dry and colour. Later like a photo, or in a pattern
  - Animal care: brush, wash and dry an animal, pull out burrs, find the plaster that fits, and give it what it eats and what it is thinking of. At the end a whole day, until it sleeps in its basket
- How it goes, on the page about the games of a child: how long each game was played in the last four weeks, and which letters and numbers go well, are being practised or are still hard
### Changed
- Writing letters and numbers: a frame and a starting point that beats show which one it is the turn of. In the levels without help a child begins with whichever it likes, and one that is half finished waits
- Counting: the basket no longer moves along with a finger. A tap on the basket or on the arrow sends it to the friend
- Puzzle: a picture that is whole comes to life by itself. A child may tap along, but does not have to any more
### Fixed
- Writing: a finger that left a letter and came back at another side drew a line right across it

## [4.3.2] - 2026-12-27
### Fixed
- A film or an episode in its original quality that never began, or stopped after a few seconds, in Firefox on a Mac. Firefox 154 to 163 throws some HEVC video away there without saying so. UnTube notices it and goes on converted, at the same moment

## [4.3.1] - 2026-12-27
### Changed
- Adding a channel or a single video begins with a "+" beside Channels, as Playlists has one. It asks which of the two, with an example of each. On a phone it stands beside Channels in the library too, instead of below the whole list
- Settings that stood in an odd place moved. Addresses of before still lead to them, and so does searching
  - The look of the login screen: from Admin, System to Admin, Sign-in, also without authentik
  - "Take turns": from Storage to Admin, Downloads, below "Downloads at once"
  - "Always keep free" and "For a new person" have a part of their own in Admin, Storage, called Space. What is left there is called The bin
  - The messages about the server: from Admin, Downloads to Admin, System
  - Incognito: from Appearance to You, beside what admins see of you. While nobody signs in it stays under Appearance
  - The time you watched: from Playback to the dashboard
- The two settings called "Address of UnTube" are now "Address in messages" and "Address for signing in"
### Fixed
- After an old address of a setting had led to its new place, the next page one opened could bring one back there
- A setting one searched for could end up below the edge of the screen instead of in the middle

## [4.3.0] - 2026-12-27
### Added
- Intros and endings of series are skipped. UnTube finds them by itself: it listens to what sounds the same in the episodes of a season, also when the intro begins at another moment each time. Where the chapters of a file name them, it takes those
- When an intro begins, a button counts down from five and then skips it. A tap skips it at once, Watch it keeps it, and Undo brings it back. After an ending the next episode follows; a scene after the names is played
- Under Settings, Playback everybody chooses for intros and for endings: after five seconds, after three, at once, only a button, or not at all. On a keyboard the key is S
- Finding them happens in the background, one file at a time: a season that somebody watches first, the rest at night between one and six, and not while a film is converted. Scan now, under Admin, Cinema, does all of them right away, shows how many per cent are done, and can be stopped. There it can be turned off too. The files are only read

### Changed
- The page Films under Admin is called Cinema, as in the menu

## [4.2.0] - 2026-12-27
### Added
- The picture of the video that plays stands on the lock screen of a phone or tablet, with the title and the channel
### Changed
- All eighteen games for children were made again, with more to do and more to see. A child plays them with its hands: it pulls, pushes, carries and steers, and something happens in the end
- Hide and seek: the friends are really gone. The child counts first, and then pushes leaves apart, lifts lids and pulls curtains
- Counting: the apples go into a basket, and the basket with its apples goes to the friend, who eats them. When there are enough, an arrow shows that the basket can go
- Pairs: little doors with somebody behind them, never more than twenty-four. Later things that belong together, and doors that change places
- Sorting: the train comes in, the child pulls the whistle and rides along
- Shapes: the rocket is filled, counted down and steered to the moon
- What's next: the caterpillar eats the piece that is missing, and becomes a butterfly with that pattern
- First letter: as it was for the first thirty levels, and after that also with monsters that only eat what begins with their letter
- Puzzle: every other level is a picture of one of the child's own videos, in real puzzle pieces. The drawings come to life when they are whole. From level 41 some pieces lie upside down
- Tracing: flowers open where the bee has been, and its pot fills with honey
- Music: after singing it back the child gives a concert, where every tap is the next note
- Writing: with a pencil, chalk, a finger in the sand or a rainbow pen. The letters come to life, there are ducks to count for each number, and the name becomes a sign with stickers that hangs with the drawings
- Drawing: a sponge, a roller, stamps with friends, and a button that lets the drawing dance
- Racing: the child chooses the wheels too, there are bumps, and ducks that only go aside for the horn
- Building: somebody moves in when it is ready. Cooking: the friend who asked for it eats it, bite by bite. Washing: the clean toy shows what it can do
### Fixed
- The template for Unraid no longer passes an empty device on, and sets the time zone

## [4.1.4] - 2026-12-27
### Fixed
- The blur that iPadOS lays over the top of an app on the home screen came back after the first touch, as soon as the colour of the page changed. An iPad looks only until that first touch for the strip that keeps the blur away, and UnTube replaced that strip with every colour. There is now one strip, which is there before anything else and stays. An iPad keeps the colour behind the clock that it had at that first touch, until UnTube is opened again or somebody else signs in

## [4.1.3] - 2026-12-27
### Added
- A single video can stand in a YouTube channel that your child has, also when it comes from another channel. Choose Add videos in the options of that channel, choose the channel in the menu of a single video, or choose it when you send a video. It stands among the videos of that channel for your child, stays when older videos are cleaned up, and is a single video again when you take the channel away
### Changed
- On the screen of a child Games stands beside the child, and the star and the hand across from it. On a tablet on its side the sun with the time that is left now goes exactly over the middle
### Fixed
- Pictures of videos stayed away or were drawn for a part when the connection broke for a moment, or when the phone or tablet put the app to sleep while they came in. UnTube now asks for them again by itself
- Some videos did not play on an iPad, or on an older iPhone or Mac: their picture is AV1, which YouTube sometimes gives as the only one of that size, and those devices do not show it. UnTube now sees what a file is and whether the device shows it, and converts it while it plays when it does not, also for a child. A file that fails for another reason is converted too, before UnTube says that it does not play

## [4.1.2] - 2026-12-27
### Fixed
- UnTube stood still for everybody after a child asked for more time, while messages have their answer buttons: the code behind those buttons was written, but that write was never finished, so nothing else could be saved until a restart. It came with 4.1.0
- A write that is left open by mistake is now finished with the answer, and the log says where it happened, so it can not lock the library any more
- Without a connection the top of the app was blurry again on iPhones and iPads in Glass. The bar that says so lay over the edge that iOS takes the colour from, and its words stood behind the clock. It now stands below the clock, on one or two lines

## [4.1.1] - 2026-12-27
### Changed
- The settings say more clearly what a page to sign in before UnTube has to let through for the answer buttons in messages: everything under `/api/answer/`, which is the path `/api/answer/*` in Pangolin. Without the star the answers still end at that page

## [4.1.0] - 2026-12-27
### Added
- Shuffle on the page of a series: every episode once, in a random order, each from its beginning. Where you were in the series stays as it was
- On the first page of Cinema a tap on the name opens the page of the series or film. The picture plays, as before
- Subtitles of a film that come too early or too late can be moved while it plays: Subtitles, Timing. A quarter of a second for each tap, faster while one holds the button, or with the keys [ and ]. Subtitles that run away from the film can be made 4% slower or faster. UnTube remembers it for that film, for everybody, and never changes the file
- A fourth way for a channel of a child: Only what I pick. Nothing of it comes by itself. A page shows everything the channel has on YouTube, and you tick what the child may have, also of a channel that does not stand in your own list. The videos stand under that channel on its screen
- A button on Films, on Series and on each folder with a place of its own to check for something new, only there. It counts up to 100% while it is busy, and then says what came
- Correct on the page of a film or series: say which one it is when UnTube has the wrong one, pick another poster, or give it a title, year, description or picture of your own. What you write stays
- What an episode is about is in Dutch when your UnTube is, and when somebody wrote it
- Films and episodes in your playlists, among the videos. They play one after the other in the same player, with the playlist beside it. Add to playlist stands on the page of a film, in the menu of an episode and beside what plays, and Add videos in a playlist finds films as well
- The search of the feed and the window with commands (Ctrl K) find films, series and episodes too
- A single video you find for a child goes under its channel when the child has that one
- Answer a child that asks for more time from the message on your phone: 15 minutes, 30 minutes or No, and To the end for a film. It needs the address of UnTube under Notifications; a page to sign in before UnTube has to let everything under `/api/answer/` through (`/api/answer/*` in Pangolin), and the settings say so when it does not
- That question also comes up in the app, on whatever page you are, with 15, 30 or 60 minutes
- Watch a video directly from YouTube, without downloading it: Watch now at Video by URL, the play button beside every video in the list of a channel, and on the page of a video that is not here any more. It plays in the player of UnTube, in up to 1080p, with its subtitles, chapters and other sounds, and goes on where you were in that browser. Keep it downloads it, also while it plays
- What you find on YouTube for a child or pick from a channel for it can be seen first without downloading it, and so can a video that somebody asks an admin for
- Now playing on the Dashboard of admins: who watches what at this moment, on which device, how far they are, and whether the server converts it. Children are shown too. Nothing of it is kept, and in Incognito there is nothing to see. Settings, You says so to everybody
- Cooking in Kids profiles is real cooking now: take a vegetable, lay it on the cutting board, cut it into pieces with the knife, and put the pieces in the pan or on the pizza
- A game of washing toys in Kids profiles, with sixty levels: brush off the mud, wipe off jam and chalk, rinse and dry. Each kind of dirt wants its own tool, and later one only finds out under the mud what it is
- Watch what your child has: a tap on a video on its page plays it in a window, also what it watched this week, what you find for it, and each video of a channel you choose from. It counts as watched for nobody
### Changed
- The button on the page of a series says only Play or Continue. Which episode that is stands below it, so a very long name no longer makes the page wider than a phone. In the list of episodes a long name gets two lines
### Fixed
- The frame of the player keeps the shape of the picture at every size of the window. In a wide, low window it had black bars left and right
- The line below a password field that the app asks for in between has the same size from the start
- The switch for "Only between" on the page of a child stays at the right on a phone, with the two times below it

## [4.0.2] - 2026-12-26
### Added
- An access token for an ntfy server that only takes messages of who it knows, below the address of that server. UnTube never shows it again and sends it to no other server
- The test of messages says what is wrong when ntfy refuses one, also when a page to sign in stands in front of it. That counted as sent before, and the message was gone
### Changed
- New topics for messages begin with `untube-`, so an ntfy server can allow `untube-*` at once. Topics from before stay as they are
### Fixed
- UnTube did not start on a server with many processor cores ("can't start new thread"): its web server took 33 threads for every core, more than the 2048 that Unraid gives a container. It now takes the same small number on every server

## [4.0.1] - 2026-12-26
### Fixed
- The top of the page on an iPhone and iPad, with UnTube on the home screen. iOS laid a blur over it in a Kids profile and in the games, and with the colours of the videos the piece behind the clock was black. Every screen now gives iOS its own colour for that piece, and the page begins in it
- The picture on the page of a film runs on to the edge of a phone

## [4.0.0] - 2026-12-26
### Added
- Cinema: films and series from folders of your own server. Give the container a folder as `/media/films` or `/media/series`, read-only, and UnTube looks through it at night or when you ask. It never changes a file there. What you were watching, what is new, and the next episode come first; everything can be filtered, sorted and searched
- A film plays as it is when the browser can show it, and is converted while it plays when it can not, with the graphics chip of an Intel processor when the container was given `/dev/dri`. Quality, sound and subtitles can be chosen, HDR is made fit for an ordinary screen, and loose subtitles that run early or late are made to fit the film
- Titles, posters, descriptions and ages from themoviedb.org, with a free key of your own under Admin, Films. Without one a film keeps the name of its file and gets a picture out of the film
- A folder can have a name of its own in the menu of Cinema, for example for videos of the children
- Films and series for a child: choose them on its page or on the page of a film. They stand under Films and TV on its screen, count for its time, and can go on tomorrow when the time is up
- Videos in a present: what a child asked for, or what was sent to it, waits in a present that opens with three taps. A switch on the page of the child
- The whole app in Dutch. Settings, Appearance, Language: as this device, English or Dutch, for each person. Messages come in the language of who gets them
- Admin, Sign-in: after how long without use a shared device asks who is watching, and after how long admins are asked for their password again, or never
- Admin, Storage: the folder for what is converted while it plays. A folder given to the container as `/transcode` is used by itself

## [3.10.1] - 2026-12-25
### Fixed
- Looking for new videos counted its hours from the start of the server, so after a restart it began to wait anew, and a server that was restarted often never looked. It remembers now when it looked last. What is late comes two minutes after the start
- The same for what happens once a day or once a week: cleaning up after the rules for old videos, renewing descriptions, and tidying the database

## [3.10.0] - 2026-12-25
### Added
- Three new games for a Kids profile, with sixty levels each. Cooking: soup and pizza from a recipe, later with numbers, from memory, and with a different order for each half. Racing: catch the stars, go round the puddles, and drive through the gate with the right colour, shape, number or sum. Building: make what you see out of blocks
- Building whatever one likes, without a task: nine blocks in six colours that fall into place. What stands there stays until it is knocked down
### Fixed
- On a touch screen with Chrome, a tap right after a quick drag was not noticed in the games

## [3.9.0] - 2026-12-25
### Added
- Switch person and Sign out: the app closes into your own picture, and the login screen comes behind it. A Kids profile closes the same way, and "Open as" on the page of a child closes into its figure and opens again from there
### Changed
- Glass and Dot open from the login screen in a way of their own. In Glass a lens grows from the face you tapped, with a bright rim and a band of half clear glass behind it. In Dot a wave of light runs over a board of lamps. Expressive stays as it was. "Reduce login screen motion" makes all of them a plain fade

## [3.8.0] - 2026-12-25
### Added
- "It's you?" can be answered with authentik instead of a password
- Whoever comes from authentik for the first time and is new here chooses a PIN first. It can be skipped
- Admin, Sign-in: "Try it" goes to authentik and back, and shows what came back and what the groups make of it. It works before authentik is switched on
- Admin, Sign-in: name and password can be switched off. Only the admin who does that keeps theirs, for when authentik does not answer. A new password from the console switches them on again
- Admin, People: the page of a person says who they are in authentik, disconnects them, and says which group their role comes from
### Fixed
- A Kids profile no longer opens where nobody has a PIN or a password to get out of it

## [3.7.0] - 2026-12-25
### Added
- Settings, You: connect your account to authentik there, or disconnect it. Both ask for your password. Whoever was made by authentik and has no password yet can choose one there

## [3.6.1] - 2026-12-25
### Changed
- Sign-in with authentik: the addresses to copy are for the address you have UnTube open at, or for the one you fill in under "Address of UnTube". With one filled in, everybody signs in there, also who begins at another address

### Fixed
- Sign-in with authentik: a home address could be shown as the one from outside, and as the Logout URI. Behind something that hides https, signing in came back to an address with http

## [3.6.0] - 2026-12-25
### Added
- Signing in with authentik, or another service with OpenID Connect. An admin sets it up under Admin, Sign-in: the page gives the addresses to copy into the service, and asks for its address, the client ID and the client secret. Groups of the service decide who is an admin and who is a member. Whoever comes for the first time connects the account with the name and password they have here, so channels and videos stay as they are, or gets an account of their own; when somebody here has the same name, it asks first whether that is them. A name and password keep working. Kids profiles stay out of this
- Signing out in authentik also signs out here, when its Logout URI is filled in (back-channel logout). The page Sign-in gives the address, and says when authentik was heard last. The same happens when a session there runs out, or an admin ends it. Who signed in with a name and password of UnTube stays in

## [3.5.0] - 2026-12-25
### Added
- Kids: a fourteenth game, Numbers. A child writes 1 to 100, each number once: first along a road with arrows, one in a level, and later two in a level with less and less help. The voice says each number before it is written. It stands next to Writing, and under Games on the child's page you can switch it off, as every game
- Kids: in First letter the voice says the letter with its word after the right picture, "N is for nose" or "N van neus". The next question waits for it

### Changed
- Kids: a digit only counts when it does not look more like another one, so a 3 does not pass for an 8

## [3.4.0] - 2026-12-25
### Added
- Kids: a human voice names the letter when a level with a letter begins, in the language of the child: a Flemish voice in Dutch, a British one in English. A tap on the task says it again, and the loudspeaker beside it turns the voice off and on. What it says is recorded beforehand and comes with the app, so nothing goes to another service. Under Games on the child's page, "Read aloud" turns it off as well
- A channel can stay out of your feed, for when you only have it for a child: "Hide from my feed" on its page and in its menu, "In my feed" with its settings and while adding it. Its videos stay on its own page, search still finds them, and children get them as before. It is each person's own choice
- Kids: choose who is dad, mom, brother, sister, grandpa, grandma, uncle or aunt, or type a word of your own, under "Looked after by" on the child's page. The child reads that instead of the name, in its own language

### Changed
- Kids: choosing a game is simpler. One row of large cards that slides, with an arrow to go on, and no numbers. It opens at the game that was played last

### Fixed
- Kids: the rocket of the shapes lay on its side on some screens, and then flew up sideways. It stands on every screen now and flies the way it points
- A child that has a channel "All at once" now also gets the videos that you choose from it yourself under Browse. Until now it only got what the check found. What was missed is added with this update
- Adding many videos of a channel at once took long, and stopped when you left the page. Now they are all on the list right away
- Kids on an iPhone: after typing, or after turning the phone, buttons could lie beside where one saw them, so the way out was hard to hit. The page now puts itself back in its place
- Kids: with the phone on its side the numbers for the PIN fell off the screen

## [3.3.0] - 2026-12-25
### Added
- Kids: thirteen games, on a playground of their own behind a new button on the hill, or a tab in the look for older children: a puzzle, drawing, shapes, sorting on a train, pairs, counting, tracing, writing, one's own name, first letters, what's next, music, and hide and seek. The child chooses what to play. Everything is in English or Dutch, as its profile says
  - Sixty levels for each game. They start with a puzzle of four pieces and three pairs, and end with 48 pieces and 24 pairs. The level grows by itself: a finished level opens the next, and every easier one can be played again
  - Writing: letters with numbers and arrows, and later joined-up letters and words. My name: first along the road, then inside the letters, then over them, and then less and less of the name is shown until it is written by heart. In capitals, as one writes it, and joined-up. When it does not work out there is more help again
  - First letter: which picture begins with this letter, which letter is missing, and making the word
  - A hand shows what to do in the first levels, and nothing can be lost. A wrong piece goes back by itself
  - What was drawn hangs in a room of the child, up to a hundred drawings
  - On the child's page, under Games: which games there are, whether playing uses the watching time, has minutes of its own or has no limit, whether the level grows or you choose it, and the drawings. "Today" says how much of the time was playing
  - Without a connection a game goes on, and what was reached is told to the server later
- On a child's page, "Reset" gives it the whole day again: all minutes for videos and games, also after "Stop for today". Bedtime stays
- "Always sign in with this profile", under Settings → You → Your devices, instead of "Others use this device too". While it is on, UnTube opens as you on this device. "Switch person" and opening a child turn it off, and then it asks who is watching

### Changed
- A video on the feed no longer says how often it was watched. When it came stands behind the name of the channel
- Leaving Kids leads to "Who's watching?", no longer straight into somebody's UnTube
- Kids: a tap on the picture shows the buttons and never pauses the video
- Kids: the videos also turn along when one drags beside them

### Fixed
- Kids: on a phone on its side the names of the channels were cut off at the bottom
- Kids: at the end of the day the sun with the minutes stood behind the buttons

## [3.2.0] - 2026-12-25
### Added
- "On its way": what you send to a child, and what a channel of it brings, shows on the child's page and on your Dashboard while it is downloaded, with how far it is, why it waits, and what went wrong. It can be taken back from there
- Kids: what somebody sent lies on the hill as a parcel that fills up while it is downloaded, with who it is from. It never shows what is in it. In the look for older children it is a line above the videos
- Kids: channels that you make yourself. Give one a name, a drawing or a photo and a colour, and put videos in it from your own library or from YouTube. They come first, before the real channels, so a video you chose is not lost among many others. A video can be in several, and stays with the child when the channel goes
- Sending a video to a child can put it straight into one of those channels
- Browse videos of a channel: search its titles. What is on the page shows at once, and YouTube looks through the whole channel. What you ticked stays ticked while you search

## [3.1.0] - 2026-12-25
### Added
- Kids: a profile for a child, added by an admin under Admin, People. Whoever adds it looks after it and finds it in their own menu
  - A hill with the channels as little figures, large pictures and hardly any words, in English or Dutch for each child. Titles are read aloud with a tap, where the device has a voice of its own
  - The sun shows how much watching time is left. Towards the end it gets sleepy and only short videos are there, and then it is night
  - Minutes for school days and weekends, the hours in which there is anything to watch, and whether the last video may play to its end
  - A child sees only the channels that you choose from your own, and nothing for 18 and over. There is no search, no advice of others and no settings
  - 15 minutes more, or stop for today, from your own phone
  - Going back to a grown-up's UnTube asks for a PIN or a password. A PIN to leave is for somebody without one, such as a babysitter, and leads to "Who's watching?" only
  - A Kids profile has no password and no PIN, and opens with a tap where a grown-up who looks after it signed in
  - A star while watching keeps a video under the child's own favourites. Those are never cleaned away
  - The child makes its own figure: eight shapes and eight colours
  - It asks for something to see by tapping a picture, such as trains or the sea, and for more time once the day is over. Whoever looks after it gets a message without names, a number at the child in their own menu, and answers with a tap. Asking for more time can be turned off
  - Single videos: look in your own videos and on YouTube, and send one to the child. It lies in front on the hill with your name on it. What it has can be taken back
  - Sending from the options of any video works for your own children too
  - What the child watched this week, with the day and how far
  - For each channel you choose: not shown, all at once, or "I look first". Then a new video waits for you: skip it, look at it first, or show it. For a channel with videos you pick those the child gets
  - A video for 18 and over always waits for a yes, also in a channel that is shown all at once
  - A second look for older children: more videos at once, a search in what they have, and asking in their own words. You choose it on the child's page
  - How many videos of a channel a child keeps, and how much space they take
  - "Always open as" on a tablet of the child: UnTube opens with the child by itself, also after 30 minutes
  - Several grown-ups can look after one child. All get the questions, and the first answer counts
  - An admin lets a member look after children. That member adds Kids profiles under Settings, You
  - A Kids profile can become a member later, with everything in it and a password of its own
- The sign-in page in the Expressive theme has a colour of its own, after the accent of the theme, with shapes of all kinds and sizes that lie somewhere else every time
- From signing in to the feed: the shapes move away and the page opens from the picture you tapped, in all themes
- An admin can choose one theme for the sign-in page of every device, with light or dark and a colour: Admin, System, "Login screen". Until then it looks as the device did last
- "Reduce login screen motion", under Settings, Appearance: a sign-in page with shapes that only move, for a browser in which it stutters. It counts for that device
- The page in the colours of your videos, so far only in Glass, can be turned on in Expressive and in Dot, where they shine through a grid of dots
- "Round corners", under Settings, Playback: off gives the player square corners. Each person chooses for themselves
- Two arrows at "Continue watching", for a mouse that cannot scroll sideways

### Changed
- The first start moves the library to a new form again, with a backup before it
- Checking for new videos by hand, skipping Shorts and the longest video are for admins. The values of the first admin count for everybody. UnTube still checks by itself
- "Playback quality" offers nothing above the quality that is downloaded
- Only an admin can have all videos of a channel. Adding a channel starts with "Only the latest", for the admin as well, and the others are not asked. Who has all videos of a channel already keeps them

### Fixed
- Automatic subtitles can be read: two lines at a time that stay until they were said, instead of a text that jumps up with every new line. This counts for the subtitles you have already too, and the files stay as they are
- The page for choosing a PIN looks the same after the feed was open
- A video that somebody sent stands in the feed as soon as it was opened, not up to 10 seconds later

## [3.0.0] - 2026-12-24
### Added
- Several people can use one UnTube, each with a feed, channels, playlists and settings of their own. Turn it on under Settings, System, Several people; until then nothing changes and nobody signs in
  - Signing in with a name and a password, and if you like a PIN on devices that you share. A shared device asks who is watching
  - The admin pages: people, their space and highest quality, storage, all downloads, and the settings of the server. The first admin cannot make themselves a member
  - Settings, You: your picture, password, PIN, space and devices, and your own data to take with you
  - A video is stored once, however many people have it. When nobody has it any more, it stays in the bin for 7 days and can be taken back at once
  - Adding a channel that is already there brings its videos without a download, and removing one says what happens to the files
  - Sending a video to someone else, with a note
  - People who ask first: a channel or video that the server does not have yet comes when an admin says yes
  - Messages on each person's own phone, and those about the server for the admins
  - A new password for an admin who forgot it, with one command on the server. Admin, People shows the line to copy, and the README has the steps, also for Unraid
- Videos, pictures and pieces of a video are only for people who signed in and have them

### Changed
- UnTube's own player is used unless you chose the one of the browser
- The first start moves the library to a new form. The backup made before that stays until you delete it, and the README says how to go back

### Fixed
- Glass and Dot: the logo stands beside the name again in the open menu, and on the feed on a phone
- Glass and Dot: the logo and the pictures of the channels in the menu no longer turn under the mouse
- The top of the feed fits on a phone when private mode, a download and your picture are all there

## [2.3.0] - 2026-12-23
### Changed
- UnTube is ready for several people. Channels, playlists, tags, rules, what you watched and your settings now belong to a person, and a video is stored once however many people have it. For one person nothing looks different and there is nothing to set up; adding people comes in a later version
- The first start moves the library to a new form. The backup made before that stays until you delete it, and the README says how to go back to 2.2.0
- "Keep its videos" when you remove a channel keeps them in the library, under Uncategorized. Before, the files stayed on the disk but UnTube no longer knew them. They stay until you delete them: "Delete videos after" and "Reject watched videos after" leave them alone
- A channel is asked for new videos once per check, and the waiting list is kept in the library, so a restart forgets no download
- Automatic cleaning leaves a video alone that was watched in the last 10 minutes

### Fixed
- A skipped video shows the real reason, also when its length was not known beforehand. A longer limit then brings it back
- What waits because downloads are paused, during quiet hours or for free space starts as soon as it can, and a full disk gives one line in the log instead of one per video
- A download cancelled before it started no longer stays on the waiting list, one that you remove from the list while it runs stops, and one cancelled at the last moment leaves no video behind
- A download that was given up gets all its tries again when you ask for it
- A rejected video that you deleted and ask for again comes into the feed
- A video removed for good is not brought back by the scan at the start
- A channel on "all, not older than" goes on trying when YouTube does not say how old a video is
- The folder of a channel goes with its last video
- Putting back the oldest backup no longer leaves you with an empty library
- A restart in the middle of a download no longer puts a half video without a title in the feed

### Removed
- The addresses that only the interface of version 1 used: `GET` of `/api/videos`, `/api/videos/<id>`, `/api/videos/rejected`, `/api/videos/search`, `/api/videos/<id>/subtitle`, `/api/tags/<id>/videos`, `/api/playlists/<id>/videos`, `/api/downloads`, `/api/downloads/control`, `/api/progress`, `/api/continue`, `/api/seen`, `/api/new-counts`, `/api/deleted`, `/api/skipped`, `/api/watch-later` and `/api/channels/<id>/speed`; `/api/videos/<id>/tags` and `POST /api/watch-later/clear`. `/api/feed` and `/api/watch/<id>` answer what they did
- The build option `UI_DIR=frontend`: the interface of version 1 does not fit this server

## [2.2.0] - 2026-12-23
### Added
- Glass: the page takes the colours of the video in view, dark in the dark and a soft tint in the light, and fades over while you scroll. A switch turns it off and a slider sets how strong it is (Settings, Appearance)

## [2.1.0] - 2026-12-23
### Added
- Two more themes besides the first look, now called Expressive (Settings, Appearance). Everything stays in its place, in light and in dark
  - Glass: after the apps on an iPhone, with a floating bar and a slider for how much shows through
  - Dot: black, white and red, with figures and progress in dots, and pictures in black and white if you like

### Changed
- The setting for light, dark or auto is now called "Light or dark"

## [2.0.4] - 2026-12-23

### Changed
- On phones, the buttons on the video are in the middle of the space above the time bar, instead of right on top of it

## [2.0.3] - 2026-12-23

A new interface, written from scratch. This is the first public release of 2.0; 2.0.0 to 2.0.2 were not published. The database stays the same, so 1.5.8 can be put back on the same data (`ghcr.io/tomfriart/untube:1.5`).

### Added
- A new interface in the style of Material 3 Expressive, for computers and phones alike: faster to open, and light or dark like your device
- A colour for the whole app: seven to choose from, one of your own, or none (Settings, Appearance)
- The dashboard shows first what needs attention, with the way to solve it
- Settings are found by searching, also from the command palette, and the result is opened and marked
- The app's own lists, clock and colour picker instead of the browser's windows
- On phones, Add is in the header of the feed and can be hidden (Settings, Appearance), and turning the phone covers the screen with the video
- All pages open without a connection once the app was opened over HTTPS

### Changed
- The feed is filtered, sorted and searched by the server, so large libraries open at once
- Nothing is asked from the server while the app is not on screen
- The progress of a download glides instead of jumping and counts video and audio as one; the speed is an average over a few seconds
- Pulling down loads the feed again only after a long, deliberate pull that can be taken back
- "New since last visit" on the dashboard is now "Not opened yet"
- The old interface is no longer part of the image; its code stays in `frontend/`

## [1.5.8] - 2026-12-13

### Added
- Thumbnails no longer depend on YouTube. UnTube keeps its own copy of every video's thumbnail and embeds it in the mp4 as cover art, so Plex, Jellyfin and file browsers show it too. When YouTube no longer has a thumbnail (removed or private videos), UnTube takes a frame from the video at 10% of its length. New downloads get this while their card says "Finishing up"; a failure here never fails the download
- Existing videos get the same treatment from a background job that starts two minutes after the upgrade and runs one file at a time at the lowest CPU and disk priority. Each file is copied with the cover into a hidden temp file next to it, and the original is replaced only after the copy is checked (same streams, same length, same tags). Files being watched, streamed or downloaded wait for the next run, and so does a file when less than 1 GB would be left free. The activity log shows when it starts and finishes; it resumes after a restart and runs daily for anything left over
- Grey "Deleted" cards keep their thumbnail, and have a "Remove" button that removes the video for good: it disappears from the feed, playlists and Watch Later, and channel checks won't download it again. Download URL can still bring it back

### Fixed
- Videos added with Download URL could not be re-downloaded after being deleted ("Its channel was removed")

## [1.5.7] - 2026-12-13

### Changed
- Card animations run twice as long: a new video unblurs over 1 second, a rejected card fades over 0.7 s, a deleted card turns grey over 0.8 s, and the other cards slide into place over 0.5 s
- "Finishing up" shows only in the download card's badge, no longer under the progress bar

### Fixed
- Re-downloading a deleted video showed its grey "Deleted" card next to the download card, and when the download ended the download card vanished and the video only came back up to 15 seconds later. The grey card is now hidden during the re-download, and the download card turns into the video in place
- Re-download reloaded the feed from the top, dropping every video loaded past the first 100

## [1.5.6] - 2026-12-13

### Added
- A finished download turns into its video card in place: the card says "Finishing up…" while the video is merged and its subtitles fetched, then the thumbnail unblurs and the video is ready to watch. The feed refreshes as soon as the download is done instead of up to 15 seconds later
- Rejecting a video asks for confirmation first
- Reject and delete are animated. A rejected card greys out and sinks away; a deleted card drains into the grey "Deleted" card, or shrinks away when deleted videos are hidden. The cards after it slide into place. With "reduce motion" turned on, cards only fade

### Fixed
- Deleting a video reloaded the feed from the top, dropping every video loaded past the first 100
- A download's card no longer switches between "Downloading" and "Processing" while its video and audio are downloaded separately
- A failed reject now shows an error instead of silently removing the card

## [1.5.5] - 2026-12-13

### Security
- The image now uses Debian 13 ("trixie") and Python 3.13 instead of Debian 12 and Python 3.11, and installs Debian's security updates at build time. Base images are pinned to a minor version instead of a patch release, so every build gets the latest base fixes
- Flask 3.1.3, Flask-CORS 6.0.5 and pip updated to fixed versions. Neither Flask issue affected UnTube in its default setup: it doesn't use Flask sessions, and CORS is off unless `UNTube_CORS_ORIGINS` is set
- Frontend build and test tools updated (Vite 8, Vitest 5, @vitejs/plugin-react 6), clearing the npm audit findings. They only run at build time; the app bundle itself had none

### Changed
- yt-dlp 2026.12.12, Deno 2.9.9, APScheduler 3.11.3
- ffmpeg 7.1 (from 5.1) and nginx 1.26 (from 1.22), from Debian 13
- Docker images are published for releases only, built once per release and tagged with the version, its minor version and `latest`. Pushes to `main` no longer publish `latest` or `sha-<commit>` images

## [1.5.4] - 2026-12-10

### Fixed
- Sidebar menu items line up again: the icons came in two sizes, so half the labels started 4px further right. Every sidebar menu icon is now 18px

## [1.5.3] - 2026-12-10

### Fixed
- iOS 26 Home Screen app: the top of the page is no longer blurred. The mobile header is now sticky, which WebKit needs to colour the top edge instead of blurring it

### Changed
- The Home Screen app on iOS starts below a solid status bar (status bar style `default`), and the browser theme colour matches the dark header instead of the red accent. Re-add the app to the Home Screen to pick up the new status bar style

## [1.5.2] - 2026-12-10

### Fixed
- Continue watching now updates when you return to the feed: it was fetched before the player had saved your last position, so the video you just watched could be missing or show old progress

## [1.5.1] - 2026-12-09

### Added
- Per-channel maximum video duration in Settings → Channels. Empty follows the global limit, 0 means no limit for that channel. Raising or removing a channel's limit re-allows the videos it skipped as too long.

### Fixed
- Setting the global maximum duration to 0 (no limit) now re-allows videos skipped as too long; changing the global limit leaves channels with their own limit alone
- An invalid value in a channel setting returns a 400 error instead of a server error

## [1.5.0] - 2026-12-09

Everything since 1.3.0.

### Added
- Prebuilt image for linux/amd64 and linux/arm64 at `ghcr.io/tomfriart/untube`, published by GitHub Actions once the tests pass; `docker-compose.yml` and the Unraid template use it
- Dashboard with queue, disk and channel health, recent activity, Continue Watching and new downloads
- Command palette (Ctrl/Cmd+K) and a search box in Settings
- Download control: pause and resume, quiet hours, queue priorities, per-channel speed limits, video/playlist/channel URL import with preview, and an `ffprobe` check of finished files
- Reliability: persistent retry queue with backoff, skip reasons, latest-mode recovery window, subtitle backfill, channel health with auto-pause, disk guard, yt-dlp update panel, Prometheus metrics
- Library: per-channel retention, Library health scan, subtitle upload (SRT or VTT), daily database backups with restore
- Optional HTTP Basic Auth, cookies for age-restricted and members-only videos, `PUID`/`PGID`/`UMASK` runtime user, `TZ`, Unraid template
- Lock-screen and notification-shade controls while a video plays: title, channel, thumbnail, play/pause, seeking, and next/previous in playlists
- 192 and 512 px app icons, including maskable icons for Android home screens
- "UnTube address" setting: new-video notifications link to the video (ntfy click action, Discord embed link, `url` in generic webhook JSON); the test notification links to UnTube
- Removing a channel can keep the video files on disk

### Changed
- Custom player rebuilt: pointer-based seek bar with keyboard seeking and touch preview, subtitle language menu, an undo notice for SponsorBlock skips, fullscreen on iOS
- Discord notifications use the video or event title as the embed title, with the channel or message below it

### Fixed
- Downloading a video that was already in the library removed it from its playlists, tags and Watch Later
- ntfy notifications failed for channel names with non-ASCII characters
- A caught-up "all"-mode channel with an age limit crashed the channel check, so later channels went unchecked
- Members-only and private uploads were looked up again on every check and could hide a public upload from latest-mode recovery; they are now recorded as skipped
- Removing a channel left its downloaded files on disk and its retries in the queue
- Auto-delete left extra subtitle languages and storyboards behind; per-channel retention erased videos from their playlists. Every deletion now works the same way
- Discord failure notifications left out the error message
- Every restart ran ffprobe on every downloaded file; files already in the library are now skipped
- The "New" feed filter was not remembered

### Removed
- Unused code: the `sidebar_order` setting, the hidden "hide video" action, and unused backend helpers

## [1.3.0] - 2026-08-04
### Added
- Playlists, Continue Watching, tags and auto-rules
- SponsorBlock, DeArrow, video comments and storyboard previews on the seek bar
- Subscription import from OPML and Google Takeout
- Per-channel playback speed

### Fixed
- Transcoding

## [1.2.0] - 2026-05-10
### Added
- One-off download — download any YouTube URL without adding a channel, pinned as "Uncategorized" in the sidebar
- Export / import backup from System settings (downloads the SQLite database as a `.db` file)
- Real uploader name and avatar fetched for Uncategorized / one-off downloads
- Video recommendations panel ("Videos you may like") shown in the player sidebar
- "More from [channel]" section in the player sidebar when more videos are available

### Changed
- Sidebar always shows "Uncategorized" pinned at the bottom when one-off downloads exist
- Player sidebar hides "More from" when the channel has no other videos and falls back to recommendations

## [1.1.0] - 2026-05-07
### Added
- Per-channel quality overrides
- Per-channel auto-delete overrides
- Subtitle / CC toggle in the video player
- Push notifications via Apprise
- HLS transcode stream support
- Pull-to-refresh on mobile
- New badge for unread/unwatched videos
- Mobile-friendly settings navigation

### Changed
- Default check interval increased to 180 minutes

## [1.0.0] - Initial release
### Added
- Channel management (add/remove by URL or @handle)
- Automatic video downloads via yt-dlp
- Quality selection (360p to 4K or best)
- Skip Shorts option
- Auto-delete videos after X days
- Built-in HTML5 video player
- Feed view filterable by channel
- Settings panel
- Docker Compose setup
