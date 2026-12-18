const app = require("./index");
const port = Number(process.env.PORT) || 3001;

app.listen(port, "0.0.0.0", () => {
  console.log("DocuMind gateway listening on port", port);
  if (process.env.TELEGRAM_BOT_TOKEN) require("./telegram");
});
