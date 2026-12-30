# Agent Office

A first-person 3D office where nine AI agents work. They are real: when you give one a task, an AI model on your own computer does the work, for free. Walk up to somebody, hand over an e-mail, a log file or a contract, and get a report with proof. Or call everybody into the meeting room and present an idea.

![The elevator opens onto a dark green lobby with a marble floor, a crystal chandelier and a grand piano](screenshot.jpg)

## Why an office, and why this one

Most AI tools are a white page with a text box. That works, but it gets boring after a while. I wanted a place that I like to come back to: you see who is working, you walk to them, and they remember you.

So the surroundings are as much a part of this project as the agents. The office is an old money detective agency on a rainy evening: walnut, forest green, burgundy and brass, lamp light, and rain on the windows. It did not start that way.

**1. The first version** worked, but it looked like any other office.

![The first version: a grey lobby with ceiling tiles and strip lights](docs/1-first-version.jpg)

**2. The second version** got old-school furniture and a lot of color. Better, but it felt like a cartoon.

![The second version: four bright rooms in orange, mint green and yellow, with retro computers](docs/2-cheerful-version.jpg)

**3. The office now.** Darker, warmer and richer in detail, with real reflections, weather, and people instead of puppets.

![Bo works at his desk in the code studio. It rains on the city behind the arched windows](docs/studio.jpg)

## Who works here

| Who | Where | Give them |
| --- | --- | --- |
| Marlow | Mail room | An e-mail, to find out if it is phishing |
| Ines | Server room | A log file, to find out what happened |
| Bo | Code studio | Source code, to find security mistakes |
| Odette | Library | Your notes, to get practice questions |
| Tariq | Archive | A question, to look it up on Wikipedia |
| Mei | Counting house | A table (CSV), to get answers with exact numbers |
| Viktor | Counting house | A contract, to find the costs and the way out before you sign |
| Nia | Drawing room | A settings file of a server or app, to find unsafe choices |
| Luca | Drawing room | Your CV and a job advert, to see what fits and what is missing |

## Start

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and [Ollama](https://ollama.com/) with the model:

```
ollama pull qwen3.5:9b
```

**As a Windows app:** get [Node.js](https://nodejs.org/) and double-click `Make the app.bat`. It makes the app, puts it on your desktop and starts it. After that you only need the icon on your desktop. The app starts the agents by itself and sends them home when you close it. F11 fills the screen.

**In a browser:** run `docker compose up --build --detach` and open http://localhost:8200.

## What was built

1. **The agents.** Five come from my project [AI Agents](https://github.com/A1ns2/ai-agents), and four new ones only work here.
2. **The office in 3D.** A lobby with an elevator, a hallway, seven rooms where the agents work, a meeting room and your own office. Every wood, marble and velvet surface is made by code.
3. **The light.** Ray-traced lamp light and reflections, light in the air, soft shadows and film colors.
4. **The people.** Nine faces, voices and characters, with hands that type and eyes that look at you.
5. **The city and the weather.** About a thousand buildings outside, clouds, and rain that you see and hear.
6. **A Windows app.** One icon starts the game and the agents together.
7. **Meetings.** Present an idea, and everybody answers from their own point of view.
8. **Memory.** They know what they worked on and what you talked about, also after a restart.
9. **Things to do.** A piano, a radio, light switches, chairs, jumping and crouching.

![Viktor and Mei sit across from your desk in your own office](docs/your-office.jpg)

## Play

- You arrive by elevator. Walk with WASD, hold Shift to go faster, crouch with C, jump with Space, and press E to talk or use something. Click once to look around with the mouse, and press Esc to get your mouse back.
- No mouse? The arrow keys walk and turn. On a phone, the left half of the screen walks and the right half looks.
- **From above:** press M or scroll back twice. The roof opens and you see all rooms like a scale model, with a list of who is working on what. Click on somebody to give a task, click on the floor to walk there, drag to move, and scroll to zoom. Press M again to walk.

![The office from above, like a scale model with an open roof](docs/from-above.jpg)

- **Call people together.** Click Meeting, or use the phone in your own office, and choose who comes: one, a few, or all nine. They come to the long table or to your office, or they stay at their desks and you phone them. Present an idea and everybody says what they think: Bo looks for the smallest first version, Mei asks who pays, Marlow thinks of how people will cheat, and Viktor asks who decides in a fight. Or just talk. You get the minutes at the end if you want them.
- **Ask about the work.** Under every report you can ask the agent about it. They also remember earlier tasks and talks, so in a meeting you can say "Mei, what did you find in the café?"
- **Use the office.** Sit on the chairs and sofas, play the grand piano with your mouse or keyboard, turn the lights of every room on and off, and put a radio on. It plays a random episode of a podcast with records from a hundred years ago.
- A note at every door tells who sits there, what they do, and what you could ask.
- Everybody answers with their own voice, and with other words every time.
- Pick up a case at the reception and bring it to the agent who can solve it. There are eleven.
- Or give an agent your own file or question.
- While an agent works, you see what they are doing above their desk. You can walk around and give others a task. The model does one task at a time, so the others wait for their turn.
- Do you prefer not to walk? The Staff button lets you talk to everybody directly.

## How it works

Five agents and the engine are the ones from [AI Agents](https://github.com/A1ns2/ai-agents). The Docker build gets one exact version of that project, so they are not copied here. Mei, Viktor, Nia and Luca only work in this office. They are in `office/crew` and use the same engine, so the same checks hold.

```
browser: the game  ->  office/server.py  ->  AI Agents  ->  Ollama
```

- The text above a desk is not made up. It is the tool that the agent uses at that moment.
- Every finding in a report has a marked line that was checked against the real material.
- Models are bad at counting and forget things, so code helps. Mei's tools do every sum, Viktor's point at sentences that often cost money, Nia's know the famous mistakes in settings, and Luca's compare the names in both texts.
- **Talking** is one model that plays nine people. First it works out what you mean: a greeting, a new idea, or a question about earlier work. That decides who answers. For a new idea nobody hears the others in the first round, because a small model only repeats the first speaker otherwise.
- **The notebook.** After every task and talk the office writes a note. Somebody who gets a question about an old task has the note, the material and the tools of that task again. Code works out the sums, and checks every number in the answer against the material. When a number did not stand there, you see that below the line. An opinion about a plan is still only an opinion.
- **What is saved.** The notebook is a file on your own computer: your reports, your talks, facts that you told about yourself, and the text of the last 15 tasks. Under Staff, "What they remember" shows everything, and lets you delete one page or all of it.
- **The radio** asks two podcasts for their list of episodes, and `office/radio.py` passes the sound on to the game. Without internet, a small band made of code plays instead. The piano is code as well.
- The office is drawn with [three.js](https://threejs.org/). There are no photos: wood, marble, leather and all other surfaces are calculated in `patterns.js` when the game starts, on all processor cores. Every surface has a color, relief, gloss and dark grooves (PBR), and some have varnish or velvet on top.
- **Ray-traced light.** `tools/bake.c` is a small path tracer. It followed the light of almost 400 lamps and windows through the office once, with four bounces. The game loads the result, so soft shadows and light that takes on the color of a wall cost almost nothing. Run `npm run bake` after you move something.
- **Live ray tracing.** For every dot of a shiny floor or table, the graphics card follows a ray through a tree of more than 600,000 triangles ([three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh)) to find what is reflected there. This runs as a normal shader, so it works without RTX. You can turn it off in Help, and it turns itself off on slow computers.
- **Instancing.** The office has more than 70,000 objects. Every box, from a book to a trim on the wall, is one shape that the graphics card gets once, with a list of places and sizes. Rooms that you cannot see are not drawn.
- **The city.** The office is on the tenth floor, and outside it is a rainy evening. The city has real depth: about a thousand buildings with lit windows, trees, traffic, and street lamps that shine in the wet roads. Clouds hang low, with a little blue from the end of the day and a warm glow from the streets.
- **The rain.** Drops sit on the windows, get too heavy and run down, with a streak of water behind them. Every drop is a small lens that shows the city upside down. You hear the rain from the place where the window is (3D sound). It gets softer when you walk away, the glass takes away the high sounds, and a wall takes away more. The sound button turns it off with the rest.
- **Low light.** Lamps have the color of real old bulbs and candles, 2200 to 2700 kelvin, and there is little light besides them. A weak lamp next to the camera keeps faces readable.
- **Volumetric light.** For every dot the graphics card walks along the line of sight in 24 steps and asks the baked light how bright the air is there. So lamps have a soft cloud of light that stops at the walls.
- **Contact shadows.** The depth of the picture tells where things meet and where corners are. Less light gets in there. This is done twice, for the size of furniture and for the last few centimetres.
- **The people.** They start as the open [MakeHuman](https://github.com/makehumancommunity/makehuman) body (CC0). `tools/people` gives each of them an age, a build and a face, paints skin with pores and wrinkles, tailors clothes around the body, and grows up to 14,000 separate hairs per person. In the game they have a skeleton with 51 bones, and faces that blink, smile and talk.
- **Subdivision surfaces.** Skin, clothes and cushions get smooth with Catmull-Clark subdivision.
- **The buildings.** They are simple shapes with a clever surface. For every dot of a wall the shader looks into the window: past the frame, into the depth of the wall, and into a room with furniture, curtains and a lamp.
- **The steps.** `steps.js` builds every step of a leather shoe: first the heel, then the sole. Marble, wood and rugs sound different, and no two steps are the same. There are no sound files.
- **The style.** An old money office: deep painted panels, bookcases with arches, mahogany desks with leather tops, crystal chandeliers, persian rugs and arched windows with heavy curtains. The colors are forest green, burgundy, walnut and old gold. The walls have silk wallpaper, columns, plaster frames with gold and carved cornices, and the mirrors really show the room. This is in `walls.js` and `noble.js`, the older office machines are in `vintage.js`. The paintings and the rugs are drawn by code as well.
- **Inverse kinematics.** `ik.js` gets the place where a hand or foot should be and works out the elbow or knee. Hands type on real keys, and feet take steps when somebody turns their chair to you.
- **Like a film.** ACES tone mapping, a little glow around lamps, muted colors with gold in the lights and green in the shadows, fine grain, and motion blur that knows how far everything is. You can turn motion blur off in Help. It starts off when your computer asks for less motion.
- The voices are the ones your browser already has, so they are free and need no key. At the desks they only read fixed lines, never your files or the reports. In a meeting they read what people say, but only with a voice that is on your computer itself. Voices that start with "Google" in Chrome are made online. If there is no English voice, you hear beeps and read the words.
- `office/static/vendor/three.js` holds only the parts of three.js and three-mesh-bvh that the game uses. `npm run vendor` makes it again.

```
app/                           the Windows app
tools/                         working out the light, and making the people
office/server.py               the API between the game and the agents
office/crew/                   the four agents that only work here
office/meeting.py              talking: what you mean, who answers, and the minutes
office/memory.py               the notebook of the office
office/brain.py                how they reach the model when they talk
office/radio.py                the podcasts
office/examples/               something to try for each of them
office/static/game/above.js    the office from above
office/static/game/council.js  who has the word at the table
office/static/game/map.js      the floor plan and finding a way
office/static/game/staff.js    the people and the cases
office/static/game/desks.js    what every agent is doing
office/static/game/world.js    walls, furniture and light
office/static/game/builder.js  instancing
office/static/game/light.js    baked light and live ray tracing
office/static/game/graphics.js drawing, and staying smooth
office/static/game/patterns.js all surfaces
office/static/game/outside.js  the sky and the city
office/static/game/air.js      light in the air, contact shadows, film colors
office/static/game/shapes.js   subdivision
office/static/game/ik.js       inverse kinematics
office/static/game/noble.js    bookcases, chandeliers, curtains, rugs
office/static/game/walls.js    panels, columns, ceilings and door frames
office/static/game/vintage.js  other furniture and machines
office/static/game/things.js   the elevator, your desk, radios and switches
office/static/game/music.js    the piano, the band and the radio
office/static/game/recital.js  playing the piano
office/static/game/bodies.js   loading skin, hair, clothes and skeletons
office/static/game/steps.js    the sound of walking and of rain
office/static/game/people.js   the agents and how they move
office/static/game/voices.js   what they say
office/static/game/panel.js    the windows
office/static/game/main.js     walking, looking and drawing
```

Your files stay on your computer. Two things use the internet: Tariq sends his search words to Wikipedia, and the radio gets its podcasts. An AI model can miss things, so check what matters yourself.

## Tests

Get [AI Agents](https://github.com/A1ns2/ai-agents) next to this folder first.

```
pip install -r ../ai-agents/requirements-dev.txt
pytest
npm install
npm test
python tests/fake_office.py
npm run play
```

The last two start the game with a stand-in for the model, and let a robot play it in Chrome. This takes some minutes without a graphics card.

The bodies come from [MakeHuman](https://github.com/makehumancommunity/makehuman): its base mesh, shapes and skeleton are CC0. The fonts are [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) and [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), both under the SIL Open Font License.
