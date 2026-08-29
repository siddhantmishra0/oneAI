import express from "express";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import router from "./routes/billing.route.js";


dotenv.config();

const PORT = process.env.PORT;

const app = express();
app.use(express.json());
app.use("/",router)

app.get("/", (req, res) => {
    res.json({message: "Billing service is running"});
})


app.listen(process.env.PORT, () => {
    console.log(`Billing service is running on port ${process.env.PORT}`);
    connectDB();
})