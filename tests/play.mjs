// Plays the game in a real browser. Start tests/fake_office.py first.
// CHROME: path of the browser. PICTURES: folder for screenshots, if you want them.

import assert from "node:assert/strict";
import puppeteer from "puppeteer-core";

const ADDRESS = process.env.ADDRESS || "http://localhost:8200/";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], protocolTimeout: 300000 });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => message.type() === "error" && !/status of 4/.test(message.text()) && errors.push(message.text()));
// Without pictures it draws fewer dots, because a computer without a graphics card is slow
await page.setViewport({ width: 1000, height: 600, deviceScaleFactor: process.env.PICTURES ? 1 : 0.3 });
// A stand-in for the voices of the computer, that remembers what was said
await page.evaluateOnNewDocument(() => {
  const voices = ["David", "Mark", "Zira", "Hazel", "George", "Ryan", "Guy", "Libby", "Heera"].map((name) => ({ name: `Microsoft ${name}`, lang: "en-US", localService: true }));
  window.said = [];
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => voices, addEventListener() {}, cancel() {}, speak: (words) => { window.said.push([words.voice.name, words.text]); setTimeout(() => words.onend(), 1500); } } });
});
const said = () => page.evaluate(() => window.said);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const picture = async (name) => process.env.PICTURES && page.screenshot({ path: `${process.env.PICTURES}/${name}.png` });
const text = (selector) => page.$eval(selector, (e) => e.textContent);
const until = (test, ...args) => page.waitForFunction(test, { timeout: 180000 }, ...args);
const press = async (label, inside = "body") => {
  const found = await page.evaluateHandle((label, inside) => [...document.querySelectorAll(`${inside} button`)].find((b) => b.textContent.startsWith(label) && !b.closest("[hidden]")), label, inside);
  assert.ok(found.asElement(), `no button "${label}"`);
  await found.asElement().click();
};
// The window draws itself again when somebody is done, so one click can miss
const shut = () => until(() => {
  document.querySelector("#panel[open] .top button")?.click();
  return !document.querySelector("#panel[open]");
});
const panelSays = (words) => until((w) => document.querySelector("#panel[open]")?.textContent.includes(w), words);
const rowButton = async (row, label) => page.evaluate((row, label) => [...document.querySelectorAll("#panel li")].find((li) => li.textContent.includes(row)).querySelectorAll("button").forEach((b) => b.textContent === label && b.click()), row, label);

try {
  await page.goto(ADDRESS);
  // Painting all surfaces takes minutes without a graphics card
  await page.waitForFunction(() => document.querySelector("#panel[open]"), { timeout: 600000 });
  await panelSays("Welcome to the office");
  await picture("1-welcome");
  await press("Start", "#panel");

  // You come out of the elevator. Then walk with the keyboard to the reception
  assert.equal(await page.evaluate(() => agentOffice.player.z > 25), true);
  await until(() => agentOffice.world.lift.ride <= 0);
  await page.keyboard.down("ArrowUp");
  await until(() => document.querySelector("#prompt").textContent.includes("cases"));
  await page.keyboard.up("ArrowUp");
  await page.keyboard.press("e");
  await panelSays("0 of 11 solved");
  await picture("2-cases");
  await rowButton("The parcel that needs a PIN", "Take this case");

  // The wrong agent sends you on
  await press("Staff");
  await rowButton("Ines", "Walk there");
  await panelSays("You need Marlow in the mail room");
  await picture("3-wrong-agent");
  await shut();

  // The right one works, and calls you when it is done
  await press("Staff");
  await rowButton("Marlow", "Walk there");
  await panelSays("Give this case to Marlow");
  await wait(1200);
  await picture("3b-carrying");
  await press("Give this case to Marlow", "#panel");
  await panelSays("You can walk around");
  await press("Walk around", "#panel");
  await wait(700);
  await picture("4-working");
  await until(() => document.querySelector("#calls").textContent.includes("Marlow is done"));
  await wait(200);
  await picture("5-done");
  await page.keyboard.press("e");
  await panelSays("Case solved");
  await panelSays("Likely phishing");
  assert.equal(await page.$eval("#panel mark", (e) => e.textContent.startsWith("Warning: A link shows")), true);
  await picture("6-report");
  assert.equal(await text("#score"), "1/11");
  await page.keyboard.press("Escape");
  await until(() => !document.querySelector("#calls").textContent.includes("Marlow"));

  // Two agents at the same time, with an example and with pasted text
  await press("Staff");
  await rowButton("Bo,", "Walk there");
  await panelSays("shop.py");
  await press("shop.py", "#panel");
  await panelSays("You can walk around");
  await shut();
  await wait(400);
  await picture("7-studio");
  await press("Staff");
  await rowButton("Odette", "Walk there");
  await until(() => document.querySelector("#field-text"));
  await page.type("#field-text", "A port is a number that tells the computer which program a packet is for.");
  await press("Give the task", "#panel");
  await panelSays("Show the answer");
  await picture("8-library");
  await shut();

  // Research without a question is refused by the form, and a problem is explained
  await press("Staff");
  await rowButton("Tariq", "Walk there");
  await until(() => document.querySelector("#field-question"));
  await press("Give the task", "#panel");
  await panelSays("Type a question first");
  await page.type("#field-question", "What is <b>TCP</b>?");
  await press("Give the task", "#panel");
  await panelSays("cannot be trusted");
  await picture("9-problem");
  await shut();

  // From above: every new agent does a task without walking
  await press("From above");
  await until(() => window.agentOffice.above.height === 1);
  await picture("10-above");
  assert.equal((await page.$$("#crew button")).length, 9);
  for (const [name, example, found] of [["Mei", "cafe.csv", "Repairs were 2670"], ["Viktor", "gym-trial.txt", "It renews"], ["Nia", "sshd_config", "Dangerous settings"], ["Luca", "first-job", "Python, Linux, Wireshark"]]) {
    await press(name, "#crew");
    await press("Give a task", "#picked");
    await panelSays(example);
    await press(example, "#panel");
    await panelSays("You can walk around");
    await shut();
    await until((name) => [...document.querySelectorAll("#crew button")].find((b) => b.textContent.includes(name)).dataset.state === "done", name);
    await press("Read the report", "#picked");
    await panelSays(found);
    await shut();
  }
  await picture("11-above-done");
  // A click on the floor walks there, and the button brings you back to your own eyes
  const before_ = await page.evaluate(() => ({ x: agentOffice.player.x, z: agentOffice.player.z }));
  await page.evaluate(() => { agentOffice.above.visit(21.5, 15, innerWidth / innerHeight, 0, 14); });
  await wait(2500);
  await page.mouse.click(500, 300);
  await until((from) => Math.hypot(agentOffice.player.x - from.x, agentOffice.player.z - from.z) > 2, before_);
  await page.keyboard.press("m");
  await until(() => window.agentOffice.above.height === 0);
  assert.equal(await page.$eval("#crew", (e) => getComputedStyle(e).display), "none");

  // A meeting: everybody comes to the table, says something, answers you, and somebody writes the minutes
  const showAll = () => until(() => {
    [...document.querySelectorAll("#panel button")].find((b) => b.textContent === "Show all")?.click();
    return document.querySelector("#answer");
  });
  await press("Meeting");
  await panelSays("Who do you want to talk to?");
  await page.type("#idea", "A free app where students of my school swap their old textbooks.");
  await press("Call everybody", "#panel");
  await until(() => document.querySelectorAll("#panel .line").length >= 1);
  await picture("12-meeting");
  assert.equal(await page.evaluate(() => Object.values(agentOffice.people).every((one) => one.group.position.x > 57)), true);
  await showAll();
  const lines = await page.$$eval("#panel .line b", (all) => all.map((e) => e.textContent));
  assert.equal(new Set(lines.map((name) => name.split(" ")[0])).size, 9);
  await page.type("#answer", "Viktor, who may join?");
  await press("Say it", "#panel");
  await until((n) => document.querySelectorAll("#panel .line").length >= n + 2, lines.length);
  await showAll();
  await press("End it, and write the minutes", "#panel");
  await panelSays("Start small.");
  await picture("13-minutes");
  await press("Send everybody back", "#panel");
  await until(() => Object.values(window.agentOffice.people).every((one) => one.group.position.x < 57));

  // Two people in your own office
  await press("Meeting");
  await press("Nobody", "#panel");
  assert.equal(await page.$eval("#panel button.main", (b) => b.disabled), true);
  await page.evaluate(() => [...document.querySelectorAll("#panel .person")].filter((e) => /Mei|Bo/.test(e.textContent)).forEach((e) => e.querySelector("input").click()));
  await page.select("#where", "office");
  await press("Call 2 people", "#panel");
  await until(() => document.querySelector("#answer"));
  assert.deepEqual(await page.evaluate(() => Object.values(agentOffice.people).filter((one) => one.group.position.x > 57 && one.group.position.z > 19).length), 2);
  await page.type("#answer", "Mei, what did you find in the cafe?");
  await press("Say it", "#panel");
  await until(() => document.querySelectorAll("#panel .line").length >= 2);
  await picture("14-your-office");
  await showAll();
  await press("Send them back", "#panel");
  await until(() => Object.values(window.agentOffice.people).every((one) => one.group.position.x < 57));

  // Talk at a desk, and read what they remember
  await press("Staff");
  await rowButton("Mei", "Talk now");
  await panelSays("Talk with Mei");
  const spoken = await page.$$eval("#panel .line", (all) => all.length);
  await page.type("#answer", "What was the biggest amount?");
  await page.keyboard.press("Enter");
  await until((n) => document.querySelectorAll("#panel .line").length >= n + 2, spoken);
  await shut();
  await press("Staff");
  await press("What they remember", "#panel");
  await panelSays("About you");
  await picture("15-memory");
  await shut();

  // Chairs, the piano, lights, jumping and crouching
  const stand = (x, z, yaw) => page.evaluate((x, z, yaw) => { agentOffice.standUp(); Object.assign(agentOffice.player, { x, z, yaw, pitch: 0, slide: null, seat: null, path: [], face: null }); }, x, z, yaw);
  const promptSays = (words) => until((w) => document.querySelector("#prompt").textContent.includes(w), words);
  const seat = await page.evaluate(async () => { const m = await import("/static/game/map.js"); return { chair: m.chairs()[1], piano: m.pianoSeat(), light: m.SWITCHES.find((one) => one.room === "studio") }; });
  await stand(seat.chair.x, seat.chair.z - 0.1, 0);
  await page.evaluate((chair) => agentOffice.sit(chair), seat.chair);
  await until(() => agentOffice.player.seat && agentOffice.player.eyes < 1.4);
  await page.keyboard.down("KeyW");
  await until(() => !agentOffice.player.seat);
  await page.keyboard.up("KeyW");
  await stand(seat.piano.x, seat.piano.z + 0.9, 0);
  await promptSays("Play the piano");
  await page.keyboard.press("e");
  await until(() => agentOffice.recital.on);
  await page.keyboard.press("a");
  await picture("16-piano");
  await page.keyboard.press("Escape");
  await until(() => !agentOffice.recital.on);
  await stand(seat.light.x, seat.light.z + (seat.light.side === "north" ? 1 : -1), seat.light.side === "north" ? 0 : Math.PI);
  await promptSays("Turn the lights off");
  await page.keyboard.press("e");
  await promptSays("Turn the lights on");
  await page.keyboard.press("e");
  await promptSays("Turn the lights off");
  // Without a graphics card a jump is only three pictures long, so the page itself has to watch
  await page.evaluate(() => { window.highest = 0; const watch = () => { window.highest = Math.max(window.highest, agentOffice.player.up); requestAnimationFrame(watch); }; watch(); });
  await page.keyboard.press("Space");
  await until(() => window.highest > 0.1);
  await until(() => agentOffice.player.up === 0);
  await page.keyboard.down("KeyC");
  await until(() => agentOffice.player.eyes < 1.1);
  await page.keyboard.up("KeyC");
  await until(() => agentOffice.player.eyes > 1.55);

  // Everybody has their own voice, and says something else every time
  const voices = new Set((await said()).map(([voice]) => voice));
  assert.equal(voices.size, 9);
  const greetings = [];
  for (let i = 0; i < 6; i++) {
    await press("Staff");
    await rowButton("Ines", "Talk now");
    await until(() => document.querySelector("#panel .says"));
    greetings.push(await text("#panel .says"));
    await shut();
  }
  assert.equal(new Set(greetings).size, 6);
  await press("Sound on");
  const before = (await said()).length;
  await press("Staff");
  await rowButton("Ines", "Talk now");
  await panelSays("Ines");
  assert.equal((await said()).length, before);
  await shut();
  await press("Sound off");

  // Dragging looks around, and walls stop you
  const place = () => page.evaluate(() => ({ ...window.agentOffice.player }));
  const start = await place();
  await page.mouse.move(600, 300);
  await page.mouse.down();
  await page.mouse.move(800, 340, { steps: 8 });
  await page.mouse.up();
  const turned = await place();
  assert.ok(Math.abs(turned.yaw - start.yaw) > 0.4);
  await page.keyboard.down("KeyW");
  await wait(5000);
  await page.keyboard.up("KeyW");
  const stopped = await place();
  assert.ok(stopped.x > 15 && stopped.x < 28 && stopped.z > 2 && stopped.z < 28, "you walked through a wall");

  // A report survives a reload
  await page.reload();
  await page.waitForFunction(() => window.agentOffice && document.querySelector("#loading").hidden, { timeout: 600000 });
  await until(() => agentOffice.game.desks.all.code.state === "done");
  assert.equal(await text("#score"), "1/11");
  assert.equal(await page.$("#panel[open]"), null);

  // A phone
  await page.setViewport({ width: 390, height: 800, deviceScaleFactor: process.env.PICTURES ? 1.5 : 0.5, isMobile: true, hasTouch: true });
  await wait(600);
  await until(() => window.agentOffice && document.querySelector("#loading").hidden);
  await press("Staff");
  await wait(200);
  await picture("10-phone");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  assert.deepEqual(errors, []);
  console.log("The whole game works");
} catch (error) {
  await picture("failed");
  console.log("Browser errors:", errors);
  console.log("Open window:", await page.evaluate(() => document.querySelector("#panel[open]")?.innerText.slice(0, 500) || "none"));
  throw error;
} finally {
  await browser.close();
}
