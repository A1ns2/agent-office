const $ = (id) => document.getElementById(id);

window.office.onStatus(({ text, problem, link }) => {
  $("text").textContent = text;
  $("lamps").hidden = problem;
  $("buttons").hidden = !problem;
  $("download").hidden = link !== "docker";
});
$("again").addEventListener("click", () => window.office.again());
$("download").addEventListener("click", () => window.office.download("docker"));
