const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
require('dotenv').config();
const courses = require('./courses');
// var http = require("http");

const app = express();

app.use(express.json());
app.set('port',3000);

app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS,POST,PUT,DELETE');
    res.setHeader('Access-Control-Allow-Headers',
        'Origin, Accept, X-Requested-With, Content-Type');
 
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
 
    next();
});

const url = process.env.MONGODB_URI;

const client = new MongoClient(url);
let db;

async function startServer() {
    try {
        await client.connect();

        console.log("Connected successfully to Learny's MongoDB");
        db = client.db('learnywebstore');

        let lessonsCollection = db.collection('lessons');

        const lessonCount = await lessonsCollection.countDocuments();
        if (lessonCount === 0) {
            await lessonsCollection.insertMany(courses);
            console.log("All lessons inserted into MongoDB.");
        } else {
            console.log("Lessons are already in the db.");
        }

        //Error handling middleware
        app.use((err, req, res, next) => {
            console.error(err);
            res.status(500).send({ error: "Server error" });
        });

        //Port environment
        const port = process.env.PORT || 3000;

        app.listen(port, () => {
            console.log(`Learny's Express.js server is running on port ${port}`);
        });

    } catch (error) {
        console.error('MongoDB connection failed:', error);
    }
}

startServer();
