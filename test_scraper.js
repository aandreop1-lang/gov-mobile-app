const axios = require('axios');
const cheerio = require('cheerio');
const Parser = require('rss-parser');

const parser = new Parser();

// 1. AADE (HTML Scraping)
async function fetchAADE() {
    console.log("\n--- Ανάκτηση από ΑΑΔΕ ---");
    try {
        const { data } = await axios.get('https://www.aade.gr/anakoinoseis', {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
        });
        const $ = cheerio.load(data);
        
        const results = [];
        $('.views-row, article').slice(0, 3).each((idx, el) => {
            const aTag = $(el).find('h2 a, h3 a, a').first();
            const title = aTag.text().trim();
            let link = aTag.attr('href');
            if (link && !link.startsWith('http')) link = 'https://www.aade.gr' + link;
            if (title && link) results.push({ title, link });
        });
        
        if (results.length === 0) {
            console.log("[ΑΑΔΕ] Δεν βρέθηκαν άρθρα.");
        } else {
            results.forEach(item => {
                console.log(`[ΑΑΔΕ] Τίτλος: ${item.title}`);
                console.log(`       Link: ${item.link}\n`);
            });
        }
    } catch (err) {
        console.error("Σφάλμα στην ΑΑΔΕ:", err.message);
    }
}

// 2. ΔΥΠΑ (HTML Scraping)
async function fetchDYPA() {
    console.log("\n--- Ανάκτηση από ΔΥΠΑ ---");
    try {
        // Η ΔΥΠΑ ίσως θέλει header για να μην μπλοκάρει (π.χ. User-Agent)
        const { data } = await axios.get('https://www.dypa.gov.gr/nea-anakoinwseis', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
            }
        });
        const $ = cheerio.load(data);
        
        const results = [];
        $('.media-news').slice(0, 3).each((idx, el) => {
            const aTag = $(el).find('p.common-title a');
            const title = aTag.text().trim();
            let link = aTag.attr('href');
            if (link && !link.startsWith('http')) link = 'https://www.dypa.gov.gr' + link;
            if (title) results.push({ title, link });
        });
        
        if (results.length === 0) {
            console.log("[ΔΥΠΑ] Δεν βρέθηκαν άρθρα με τους τρέχοντες selectors.");
        } else {
            results.forEach(item => {
                console.log(`[ΔΥΠΑ] Τίτλος: ${item.title}`);
                console.log(`       Link: ${item.link}\n`);
            });
        }
    } catch (err) {
        console.error("Σφάλμα στη ΔΥΠΑ:", err.message);
    }
}

// 3. ΕΦΚΑ (HTML Scraping)
async function fetchEFKA() {
    console.log("\n--- Ανάκτηση από ΕΦΚΑ ---");
    try {
         const { data } = await axios.get('https://www.efka.gov.gr/el/anakoinoseis', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
            }
         });
         const $ = cheerio.load(data);
         
         const results = [];
         $('.views-row').slice(0, 3).each((idx, el) => {
             const title = $(el).find('a').text().trim();
             let link = $(el).find('a').attr('href');
             if (link && !link.startsWith('http')) link = 'https://www.efka.gov.gr' + link;
             if (title && link) results.push({ title, link });
         });
         
        if (results.length === 0) {
            console.log("[ΕΦΚΑ] Δεν βρέθηκαν άρθρα με τους τρέχοντες selectors.");
        } else {
            // Remove duplicates which sometimes appear because of wrapper links
            const uniqueResults = [...new Map(results.map(item => [item.link, item])).values()];
            uniqueResults.forEach(item => {
                console.log(`[ΕΦΚΑ] Τίτλος: ${item.title}`);
                console.log(`       Link: ${item.link}\n`);
            });
        }
    } catch (err) {
        console.error("Σφάλμα στον ΕΦΚΑ:", err.message);
    }
}

async function runTest() {
    console.log("=== Ξεκινάει η δοκιμή ανάκτησης άρθρων ===\n");
    await fetchAADE();
    await fetchDYPA();
    await fetchEFKA();
    console.log("=== Ολοκληρώθηκε ο έλεγχος ===");
}

runTest();
