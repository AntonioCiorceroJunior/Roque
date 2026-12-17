const { chromium, _electron } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const fs = require("node:fs"),
    dir = fs.mkdtempSync(
      require("node:path").join(require("node:os").tmpdir(), "roque-mp-"),
    );
  const app = await _electron.launch({ args: ["--user-data-dir=" + dir, "."] });
  let b;
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(7000);
    await p.waitForLoadState("load");
    await p.click("#friends");
    await p.selectOption("#network", "127.0.0.1");
    const wp = app.waitForEvent("window", { timeout: 7000 });
    await p.click("#host");
    const h = await wp;
    const setup = (pg) => {
      pg.setDefaultTimeout(7000);
      pg.on("pageerror", (e) => console.log(e.message));
      pg.on("dialog", (d) => d.accept());
      pg.on("console", (msg) => {
        if (
          msg.type() === "error" &&
          !msg.text().includes("ERR_CONNECTION_REFUSED")
        )
          console.log(msg.text().slice(0, 110));
      });
    };
    setup(h);
    await h.waitForFunction(() =>
      document.querySelector("#invite")?.value?.includes("#"),
    );
    const link = await h.inputValue("#invite");
    assert.notEqual(link, h.url());
    b = await chromium.launch({ channel: "chrome" });
    const g = await b.newPage({ viewport: { width: 390, height: 830 } });
    setup(g);
    await g.goto(link);
    await h.waitForFunction(() => !document.querySelector("#resign").disabled);
    await g.waitForSelector("#board cg-board piece");
    await h.waitForTimeout(350);
    const {checkSquares}=require('./test.cjs');
    await checkSquares(h);
    await checkSquares(g);
    async function move(pg, x, y, z, t) {
      let a = await pg.locator("#board").boundingBox();
      for (let [u, v] of [
        [x, y],
        [z, t],
      ])
        await pg.mouse.click(
          a.x + (a.width * (u - 0.5)) / 8,
          a.y + (a.height * (v - 0.5)) / 8,
        );
    }
    await move(h, 5, 7, 5, 5);
    await g.waitForFunction(() =>
      document.querySelector("#moves").textContent.includes("e4"),
    );
    await move(g, 4, 7, 4, 5);
    await h.waitForFunction(() =>
      document.querySelector("#moves").textContent.includes("e5"),
    );
    await g.reload();
    await g.waitForFunction(() =>
      document.querySelector("#moves").textContent.includes("e5"),
    );
    console.log("sync+reload", await h.textContent("#moves"));
    await g.click("#resign");
    await h.waitForSelector("#again");
    await h.waitForSelector("#board .kingMark.win[data-king=w]");
    await g.waitForSelector("#board .kingMark.loss[data-king=b]");
    await h.click("#again");
    await g.waitForTimeout(1500);
    await g.click("#again");
    await g.waitForSelector("#board.orientation-white");
    assert.equal(await g.locator(".kingMark").count(), 0);
    await move(g, 4, 7, 4, 5);
    await h.waitForFunction(() =>
      document.querySelector("#moves").textContent.includes("d4"),
    );
    console.log("rematch", await h.textContent("#moves"));
    await h.close();
    await p.waitForTimeout(300);
    await assert.rejects(fetch(link));
    console.log("closed OK");
  } finally {
    await b?.close();
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e.message.replace(/#[a-f0-9]{48}/g, "#...").slice(0, 400));
  process.exitCode = 1;
});
