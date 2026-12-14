const express = require('express');
const { MongoClient, ObjectId } = require('mongodb');
require('dotenv').config();
const courses = require('./courses');
const teachers = require('./teachers');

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

app.use((req,res,next) => {
    req.time = new Date().toISOString();
    console.log(`${req.method} Request received at ${req.time} -- Hostname: ${req.hostname}, Path: ${req.path}, Query: ${JSON.stringify(req.query)}`);
    next();
});

app.use('/images', express.static('images'));

//If the image was not found in the folder above, send an error message
app.use('/images', (req, res) => {
    res.status(404).send({ error: "Image not found" });
});

const url = process.env.MONGODB_URI;

const client = new MongoClient(url);
let db;

async function startServer() {
    try {
        await client.connect();

        console.log("Connected successfully to Learny's MongoDB");
        db = client.db('learnywebstore');

        const lessonsCollection = db.collection('lessons');
        const ordersCollection = db.collection('orders');
        const teachersCollection = db.collection('teachers');

        const lessonCount = await lessonsCollection.countDocuments();
        if (lessonCount === 0) {
            await lessonsCollection.insertMany(courses);
            console.log("All lessons inserted into MongoDB.");
        } else {
            console.log("Lessons are already in the db.");
        }

        const numOfTeachers = await teachersCollection.countDocuments();
        if (numOfTeachers === 0) {
            const allLessons = await lessonsCollection.find({}).toArray();

            const teachersToInsert = teachers.map(function handleTeacher(teacher) {
                return {
                    firstName: teacher.firstName,
                    lastName: teacher.lastName,
                    lessonIDs: allLessons
                        .filter(function isTaught(lesson) {
                            return teacher.lessonsTaught.includes(lesson.id);
                        })
                        .map(function getLessonId(lesson) {
                            return lesson._id;
                        })
                };
            });

            await teachersCollection.insertMany(teachersToInsert);
            console.log("All teachers inserted into MongoDB.");
            
        } else {
            console.log("Teachers are already in the db.");
        }

        app.get('/', (req, res) => {
            res.send('Select a collection, e.g. /lessons/ or /orders');
        });

        app.param('collectionName', (req, res, next, collectionName) => {
            req.collection = db.collection(collectionName);
            next();
        });

        app.get('/collection/:collectionName', async (req, res, next) => {
            try {
                const result = await req.collection.find({}).toArray();
                res.send(result);
            } catch (error) {
                next(error);
            }
        });

        app.get('/lessons', async (req, res, next) => {
            try {
                const lessons = await lessonsCollection.find({}).toArray();
                res.send(lessons);
            } catch (error) {
                next(error);
            }
        });

        app.post('/collection/:collectionName', async (req, res, next) => {
            try {

                if (req.params.collectionName !== 'orders') {
                    return res.status(403).send({ msg: 'You can only add to the "orders" collection' });
                }
                const order = await req.collection.insertOne(req.body);
                res.status(201).send({
                    msg: 'Order added successfully',
                    insertedID: order.insertedId
                });
            } catch (error) {
                next(error);
            }
        }); 

        app.put('/lessons/:id', async (req, res, next) => {
            try {
                if (!ObjectId.isValid(req.params.id)) {
                    return res.status(400).send({ msg: "Invalid LessonID" });
                }

                const updatedLesson = await lessonsCollection.updateOne(
                    { _id: new ObjectId(req.params.id) },
                    { $set: req.body }
                );

                res.send(
                    updatedLesson.matchedCount === 1 ? { msg: "Lesson\'s available spaces successfully updated." } : { msg: 'Error. Lesson not found' }
                );
            } catch (err) {
                next(err);
            }
        });

        app.get('/enrolment/:id', async (req, res, next) => {
            try {
                if (!ObjectId.isValid(req.params.id)) {
                    return res.status(400).send({ msg: "Invalid LessonID" });
                }

                const lesson = await lessonsCollection.findOne({
                    _id: new ObjectId(req.params.id)
                });

                if (!lesson) {
                    return res.status(404).send({ msg: 'Error. Lesson not found' });
                }

                const ordersWithLesson = await ordersCollection.find({
                    "lessons.lessonID": req.params.id
                }).toArray();

                let enrolment = 0;
                ordersWithLesson.forEach(function (order) {
                    order.lessons.forEach(function (orderedLesson) {
                        if (orderedLesson.lessonID === req.params.id) {
                            enrolment += orderedLesson.quantity;
                        }
                    });
                });

                res.send({
                    lessonID: req.params.id,
                    title: lesson.title,
                    enrolment: enrolment
                });

            } catch (error) {
                next(error);
            }
        });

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
