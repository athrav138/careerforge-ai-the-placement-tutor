const https = require("https");
const fs = require("fs");
const path = require("path");

const dir = path.join("public", "landing");
fs.mkdirSync(dir, { recursive: true });
const url =
  "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=88";

https
  .get(url, { headers: { "User-Agent": "CareerForgeAI" } }, (response) => {
    if (response.statusCode !== 200) {
      console.error("Download failed:", response.statusCode);
      response.resume();
      process.exitCode = 1;
      return;
    }
    const file = fs.createWriteStream(path.join(dir, "career-opportunity.jpg"));
    response.pipe(file);
    file.on("finish", () => {
      file.close(() => console.log("Downloaded career opportunity image"));
    });
  })
  .on("error", (error) => {
    console.error(error);
    process.exitCode = 1;
  });
