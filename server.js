const axios = require('axios');
const cheerio = require('cheerio');
const sqlite3 = require('sqlite3').verbose();
const cron = require('node-cron');
const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const KEYWORDS = ['επιδότηση', 'πρόγραμμα', 'εργασία', 'εξοικονομώ', 'προσλήψεις', 'θέση', 'κατοικία', 'αναδρομικά'];

// ==== ΡΥΘΜΙΣΗ CLOUD WEB SERVER (ΦΑΣΗ 3) ====
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());

app.get('/', (req, res) => {
    res.send('Gov Scraper Backend is running 24/7!');
});

app.get('/api/announcements', async (req, res) => {
    try {
        if (isCloudDB) {
            const result = await db.query('SELECT link, title, source, date_added as date FROM articles ORDER BY date_added DESC LIMIT 30');
            res.json(result.rows);
        } else {
            db.all('SELECT link, title, source, date_added as date FROM articles ORDER BY date_added DESC LIMIT 30', [], (err, rows) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json(rows);
            });
        }
    } catch (err) {
        res.status(500).json({ error: 'Server Error' });
    }
});

app.listen(PORT, () => {
    console.log(`✅ Web server ακούει στην πόρτα ${PORT} (απαραίτητο για Cloud Deployment).`);
});
// ============================================

// ==== ΡΥΘΜΙΣΗ ΒΑΣΗΣ ΔΕΔΟΜΕΝΩΝ (ΕΠΙΛΟΓΗ Β: CLOUD POSTGRES) ====
let db;
let isCloudDB = false;

// Ανεβάζοντάς το στο ίντερνετ, θα δώσουμε το DATABASE_URL της Supabase ως Secret
if (process.env.DATABASE_URL) {
    console.log("✅ Σύνδεση με Μόνιμη Επαγγελματική Cloud Βάση (PostgreSQL)...");
    isCloudDB = true;
    db = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: { rejectUnauthorized: false } 
    });
    
    // Δημιουργία πίνακα αν δεν υπάρχει
    db.query(`CREATE TABLE IF NOT EXISTS articles (
        link TEXT PRIMARY KEY,
        title TEXT,
        source TEXT,
        date_added TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )`).catch(err => console.error("Σφάλμα δημιουργίας πίνακα (Cloud):", err.message));

} else {
    // Όταν τρέχουμε τοπικά στον υπολογιστή χωρίς URL, χρησιμοποιεί το ελαφρύ τοπικό αρχείο sqlite
    console.log("ℹ️ Δεν βρέθηκε DATABASE_URL. Σύνδεση με Τοπική Βάση (SQLite)...");
    db = new sqlite3.Database('./announcements.db');
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS articles (
            link TEXT PRIMARY KEY,
            title TEXT,
            source TEXT,
            date_added DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);
    });
}
// ==============================================================

function matchesFilter(title) {
    const lowerTitle = title.toLowerCase();
    return KEYWORDS.some(keyword => lowerTitle.includes(keyword));
}

// Κεντρικός Μηχανισμός Αποθήκευσης και Push Ειδοποίησης (Υποστηρίζει και SQLite και Postgres)
async function checkAndSaveArticle(title, link, source) {
    if (!matchesFilter(title)) return;

    try {
        let isNew = false;
        
        // Λογική της επαγγελματικής Βάσης Δεδομένων
        if (isCloudDB) {
            const res = await db.query('SELECT link FROM articles WHERE link = $1', [link]);
            isNew = res.rows.length === 0;
            if (isNew) {
                await db.query('INSERT INTO articles (link, title, source) VALUES ($1, $2, $3)', [link, title, source]);
            }
        // Λογική της αρχικής τοπικής Βάσης Δεδομένων
        } else {
            isNew = await new Promise((resolve, reject) => {
                db.get('SELECT link FROM articles WHERE link = ?', [link], (err, row) => {
                    if (err) reject(err);
                    resolve(!row);
                });
            });
            if (isNew) {
                await new Promise((resolve, reject) => {
                    db.run('INSERT INTO articles (link, title, source) VALUES (?, ?, ?)', [link, title, source], (err) => {
                        if (err) reject(err);
                        resolve();
                    });
                });
            }
        }

        // Αν το άρθρο είναι ολοκαίνουριο και δεν το έχουμε ξαναδεί
        if (isNew) {
            console.log(`\n🔔 ΝΕΑ ΕΙΔΟΠΟΙΗΣΗ: Βρέθηκε νέο πρόγραμμα!`);
            console.log(`   Μέσα από: ${source}`);
            console.log(`   Τίτλος:   ${title}`);
            console.log(`   Link:     ${link}`);
            // Στο μέλλον εδώ θα καλείται το API του Expo Push Notifications
        }
    } catch (err) {
        console.error("Σφάλμα Βάσης:", err.message);
    }
}

// =================== Λειτουργίες Σαρωτή (Scraping) ===================
async function fetchAADE() {
    try {
        const { data } = await axios.get('https://www.aade.gr/anakoinoseis', { headers: { 'User-Agent': 'Mozilla/5.0' } });
        const $ = cheerio.load(data);
        $('.views-row, article').slice(0, 10).each((idx, el) => {
            const aTag = $(el).find('h2 a, h3 a, a').first();
            const title = aTag.text().trim();
            let link = aTag.attr('href');
            if (link && !link.startsWith('http')) link = 'https://www.aade.gr' + link;
            if (title && link) checkAndSaveArticle(title, link, 'ΑΑΔΕ');
        });
    } catch (err) { console.error("Σφάλμα στην ΑΑΔΕ:", err.message); }
}

async function fetchDYPA() {
    try {
        const { data } = await axios.get('https://www.dypa.gov.gr/nea-anakoinwseis', { headers: { 'User-Agent': 'Mozilla/5.0' } });
        const $ = cheerio.load(data);
        $('.media-news').slice(0, 10).each((idx, el) => {
            const aTag = $(el).find('p.common-title a');
            const title = aTag.text().trim();
            let link = aTag.attr('href');
            if (link && !link.startsWith('http')) link = 'https://www.dypa.gov.gr' + link;
            if (title && link) checkAndSaveArticle(title, link, 'ΔΥΠΑ');
        });
    } catch (err) { console.error("Σφάλμα στη ΔΥΠΑ:", err.message); }
}

async function fetchEFKA() {
    try {
         const { data } = await axios.get('https://www.efka.gov.gr/el/anakoinoseis', { headers: { 'User-Agent': 'Mozilla/5.0' } });
         const $ = cheerio.load(data);
         const results = [];
         $('.views-row').slice(0, 10).each((idx, el) => {
             const title = $(el).find('a').text().trim();
             let link = $(el).find('a').attr('href');
             if (link && !link.startsWith('http')) link = 'https://www.efka.gov.gr' + link;
             if (title && link) results.push({ title, link });
         });
         const uniqueResults = [...new Map(results.map(item => [item.link, item])).values()];
         uniqueResults.forEach(item => checkAndSaveArticle(item.title, item.link, 'ΕΦΚΑ'));
    } catch (err) { console.error("Σφάλμα στον ΕΦΚΑ:", err.message); }
}

// Εκκίνηση λειτουργιών σαρωτή
async function runScrapers() {
    console.log(`[${new Date().toISOString()}] Γίνεται σάρωση των κυβερνητικών ιστοσελίδων...`);
    await fetchAADE();
    await fetchDYPA();
    await fetchEFKA();
}

// Επανάληψη Κάθε 1 Ώρα
cron.schedule('0 * * * *', runScrapers);

runScrapers();
console.log("Το σύστημα παρακολουθεί ενεργά τον ιστό!");
