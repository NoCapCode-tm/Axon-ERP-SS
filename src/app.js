import express from "express"
import Cookieparser from "cookie-parser"
import { superadminrouter } from "./routes/superadmin.routes.js"
import { adminrouter } from "./routes/admin.routes.js"
import cors from "cors"
const app = express()
const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:3001",
  "https://nocapcode.cloud",
  "https://atlas.nocapcode.cloud",
  "https://atlas-ten-wine.vercel.app",
  
];




app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true); // Postman / server calls

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);


app.use(express.json({limit:"16mb"}))
app.use(express.urlencoded({extended:true,limit:"16kb"}))
app.use(express.static("public"))
app.use(Cookieparser())


app.use("/api/v1/superadmin",superadminrouter)
app.use("/api/v1/admin",adminrouter)

export default app