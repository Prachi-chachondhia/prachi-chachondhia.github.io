# Personal website

A static site of four pages (`index.html`, `research.html`, `experience.html`, `stories.html`), plus the Atlas at `atlas/index.html`: no build step, no framework. Open `index.html` in a browser, or serve the folder:

    python3 -m http.server 8000      # then open http://localhost:8000

## Files

- `index.html`: Home: the walk game, the introduction, About (the river) and News.
- `research.html`: the "Day and night" street game, Projects (the Atlas), Startup (Netrica.AI) and Papers.
- `experience.html`: Experience, Education and Skills.
- `stories.html`: Lab Tales and Photography.
- Every page repeats the same `<head>` (with the Bhopal clock script), the menu and the footer: a change to the menu or the footer goes into all four files. Each page loads only the scripts it needs, and ends with a link to the next page. Links between pages name the page, such as `stories.html#tale-igarss`. Edit the pages directly.
- `atlas/index.html`: the Bhopal Urban Intelligence Atlas, one self-contained file (the reviewed public build), with its text raised to a 10 pt minimum for this site: every CSS font size under 13.33 px is 13.5 px, the map labels drawn by the script are 13.5 px, and the facility dots are larger at close zoom so their letters fit. To update it, replace this file with a newer public build and make the same change again.
- `css/style.css`: colours and layout. The light and night palettes are the two blocks at the top.
- `js/street.js`: the day/night street photographs in the "Day and night" section, after About. It opens on the safety game ("Would you feel safe?": by day, after dark, then what would make the street feel safer, which points to that cue on the photo); the other tabs are the plain day/night wipe, the cues and the segmentation view. Text, cue dots (`x`, `y` in % of the photo) and model shares are in `PLACES`; the "feel safer" options are in `FIX`.
- `assets/img/street/`: the three day/night pairs (1600 x 900, faces and number plates blurred by hand) and the model overlays (`-seg.png`). They are frames from the June-July 2024 day/night route surveys, each day frame lined up with its night frame.
- `js/site.js`: night mode and the photo viewer. The page keeps Bhopal time: from sunset to sunrise in Bhopal it opens at night (the sun times are worked out by `window.BHOPAL` in the small script at the top of `index.html`). The Night/Day switch in the menu overrides it for that visitor, and "Follow Bhopal time" on the map hands it back.
- `js/photos.js`: the photography line: five journeys as stops on one line, stepping through the photos of each; "View large" opens the photo viewer.
- `js/route.js`: the transit-line progress bar under the menu, with a stop for each section of the page you are on.
- `js/river.js`: the About section is a river of stops (`.river`, an `<ol>` in `index.html`, in date order). CSS lays the stops out as a three-column meander on wide screens (the `grid-area` of each `.rs:nth-child`) and as one column on phones; the script draws the water through the `.rs-dot` of each stop and lets it flow in once. To add a stop, add an `<li class="rs">` and give it a place in that grid. The full story text is under "Read the whole story" (`details.story-more`). The village stop (`#rs-why`, Pandori) and the PhD stop (`#rs-phd`) are marked `rs-spark`: gold dots, and a link from the girl's remark to the research question it became.
- `js/walk.js` and `js/walk-data.js`: the "Walk home" game, which opens the page under a one-line question (the `.opening` section, which also holds the Bhopal time line). The data comes from OpenStreetMap: a walkable street graph of central Bhopal, water, parks (`green`), landmarks (`marks`) and lake names (`lakes`), made by `python tools/build_walk.py js/walk-data.js EXTRACT.gpkg` (the preset walks are the `walks` list in that script, the landmarks its `LM` list); it loads only when the game comes near the screen. The two routes use road type only: the shortest way, and one where lanes count 3.5 times their length and connecting roads 1.6 times (`COST` in `js/walk.js`). A woman walks the route while the visitor holds the "Hold to walk" button (or lets her walk by herself), and the map follows her at street level; where the two routes part she stops and the visitor chooses. A Night / Day switch at the top of the panel beside the map, with the clock (10 pm or 2 pm) changes the map colours, the simulation and her thoughts. The simulation is not data: streetlights (`LAMP`: spacing and share missing per road type), roadside trees (`TREE`) and groups of people (`CROWD` per 100 m and `MIX`: share of men only and mixed, the rest women only, per road type and time of day) are placed with a fixed random seed per street, so every visit is the same. Shops and chai stalls (`SHOP` per 100 m, `OPEN`: share open by time of day) and traffic (autos, cars, bikes and buses on the main and connecting roads near the routes, `traffic()`) are simulated the same way. At street level everything is drawn as a small picture (`symbol()` for trees, streetlights, broken lights and shops; `figure()` for people; `woman()` for her, larger, in a kurta and dupatta, with a ring of light at her feet); seen from above they become dots. What she thinks is the `THINK` list (by time of day and what she passes). She walks at an unhurried pace (`R.speed` in `compare()`), and stops for a moment to look at what she likes (`LOOK`, `PAUSE`, no more than once every 2.6 s), thinking first (dots in the bubble) and then saying it; after dark she walks faster past groups of men and where there is no streetlight for a while (`pace()`). How she feels is a level that each thing she passes moves (`MOODD`) and that drifts back to what the street is like (`BASE`); the face on the map shows it as at ease, alert or uneasy, and the result gives the share of the walk she was at ease (`moodRun()`) with a coloured band of how she felt from start to home (`strips()`; before and after when the way is lit up). The note on the simulation sits at the foot of the panel (`.walk-side`). After a night walk, "Light up her way" adds streetlights every 30 m along the dark stretches of her route (`lightUp()`) and walks it again, so the result compares the two. Between walks the street stays animated for a minute (`ambient()`); with reduced motion nothing moves and she arrives at once. The result panel is kept short: distance and time, how long she felt at ease, a row of small pictures counting what she passed (`tally()`), one line from my research, and the buttons. OSM has no `lit` tags for these streets, which is why the lights are simulated.
- `assets/img/`: photos. Each photo has a full copy (`01.jpg`) and a small one for the page (`01-t.jpg`, at most 640 px).

After changing `style.css` or a script, raise the `?v=21` after its name in all four pages so browsers fetch the new copy.

## Common edits

- **News**: copy one `<li>` in the News list and change the date and text. Newest first.
- **A paper**: copy one `<li class="pub">` and point its `<img>` at a 340 x 256 picture in `assets/img/papers/`.
- **Sections**: each section is a `<section class="sec">` with its title in `.sec-h` (left rail, a stop on the line) and its content in `.sec-b`. To add one, copy a section and add its link to the menu; the progress line under the menu picks it up.
- **A project**: Projects holds one wide card (`.feature`) for the Atlas and, below it, two small text cards (`.feature plan` inside `.plans`) for work in preparation. When a paper is out, replace its small card with a wide one. Netrica.AI has its own Startup section.
- **Lab Tales photos**: add `NN.jpg` and `NN-t.jpg` to the event's folder under `assets/img/tales/`, then add a line `<a href="assets/img/tales/EVENT/NN.jpg" data-alt="..."></a>` inside that card's hidden list. Update the photo count in the caption.
- **Photography**: add the two files under `assets/img/photos/STATE/` and a matching `<a href="..." data-thumb="...-t.jpg" data-alt="...">` inside that journey's `trip-set`; update the photo count on its stop.

## Publishing on GitHub Pages

1. Create a public repository named `USERNAME.github.io` (use your GitHub username).
2. Put the contents of this folder at the top of the repository and push.
3. In the repository's Settings, Pages: deploy from the `main` branch, root folder.

The site appears at `https://USERNAME.github.io/` within a minute or two.

To change the site later, edit the files here, then commit and push again; GitHub Pages republishes within a minute or two.
