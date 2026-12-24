// Installing the game as an app, and using new versions.

const button = (id) => document.getElementById(id);

// Browsers that can install the game tell us with this event.
let installEvent = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installEvent = event;
  button("install-button").hidden = false;
});
button("install-button").addEventListener("click", async () => {
  button("install-button").hidden = true;
  await installEvent?.prompt();
  installEvent = null; // it only works once
});

// While working on the game, saved copies would hide the changes.
if ("serviceWorker" in navigator && location.hostname !== "localhost") {
  const registration = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });

  // A new version waits until the player wants it, so no game is interrupted.
  const offerUpdate = () => { button("update-button").hidden = !registration.waiting; };
  offerUpdate();
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" && registration.active) offerUpdate();
    });
  });

  let isUpdating = false;
  button("update-button").addEventListener("click", () => {
    isUpdating = true;
    registration.waiting?.postMessage("use new version");
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (isUpdating) location.reload();
  });
}
