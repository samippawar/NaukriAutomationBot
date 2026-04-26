import puppeteer from 'puppeteer-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { marked } from 'marked';
import markdownpdf from 'markdown-pdf';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

// Configuration
const config = {
    geminiApiKey: process.env.GEMINI_API_KEY,
    naukriEmail: process.env.NAUKRI_EMAIL,
    naukriPassword: process.env.NAUKRI_PASSWORD,
    masterResumePath: process.env.MASTER_RESUME_PATH || './master_resume.txt',
    jobTitle: process.env.JOB_TITLE || 'Lead Software Engineer',
    location: process.env.LOCATION || 'Mumbai',
    expectedCtc: process.env.EXPECTED_CTC || '3000000',
    experience: process.env.EXPERIENCE || '5',
    noticePeriod: process.env.NOTICE_PERIOD || '30 Days'
};

// Initialize Gemini
const genAI = new GoogleGenerativeAI(config.geminiApiKey);

/**
 * Step 1A: Evaluate if the Job Description strictly matches the candidate's core technologies
 */
async function evaluateJobMatch(masterResume, jobDescription) {
    if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
        console.log('No API key found. Using basic keyword matching instead of AI...');
        
        // Basic Keyword Matching Logic (No API Required)
        const jdLower = jobDescription.toLowerCase();
        
        // Mandatory Skills (Must have at least one)
        const coreSkills = ['.net', 'c#', 'angular', 'asp.net'];
        const hasCoreSkill = coreSkills.some(skill => jdLower.includes(skill));
        
        // Dealbreakers (Reject if these are primary requirements)
        // We only check for dealbreakers if the JD DOES NOT have a core skill
        const dealbreakers = ['java ', 'python', 'react', 'node.js', 'php', 'ruby', 'golang'];
        const hasDealbreaker = dealbreakers.some(skill => jdLower.includes(skill));

        if (!hasCoreSkill) {
            return { isMatch: false, reason: "Missing core skills (.NET, C#, Angular) in JD." };
        }
        
        // If it has a core skill, we ignore dealbreakers (e.g. they might ask for ".NET or Java")
        return { isMatch: true, reason: "Passed basic keyword matching (.NET/C#/Angular found)." };
    }

    console.log('Evaluating if job is a strict match for your skills...');
    const prompt = `
    You are a strict technical recruiter. 
    Evaluate if the candidate's Master Resume has the required skills for the Job Description.
    
    Candidate's Resume:
    ${masterResume}
    
    Job Description:
    ${jobDescription}
    
    Rule: The candidate MUST NOT apply to jobs that require mandatory core technologies NOT present in their resume. For example, if the JD requires Java, Python, React, AWS, or Node.js as a primary skill, and the candidate only has C#, .NET, Angular, you MUST reject it.
    
    Respond ONLY with a valid JSON object in this exact format (no markdown blocks, just raw JSON):
    {
        "isMatch": true/false,
        "reason": "Short explanation of why it matches or what mandatory skills are missing."
    }
    `;

    try {
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash-latest" });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();
        
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            return JSON.parse(jsonMatch[0]);
        }
        return { isMatch: false, reason: "Could not parse AI response." };
    } catch (error) {
        console.error('Error evaluating job match with Gemini:', error);
        return { isMatch: true, reason: "Error during evaluation, defaulting to apply." };
    }
}

/**
 * Step 1B: Tailor Resume (or fallback to Master Resume)
 */
async function tailorResume(masterResume, jobDescription) {
    if (!config.geminiApiKey || config.geminiApiKey === 'your_gemini_api_key_here') {
        console.log('No Gemini API Key found. Skipping AI tailoring and using the Master Resume directly...');
        
        // Basic Keyword Injection (No API Required)
        // We will inject the exact job title from the JD into your summary
        const jobTitleMatch = jobDescription.match(/(Senior|Lead|Principal)?\s*(Software Engineer|Developer|\.NET Developer|Full Stack Developer)/i);
        const extractedTitle = jobTitleMatch ? jobTitleMatch[0] : 'Lead Software Engineer';
        
        let tailoredResume = masterResume.replace(
            /<strong>Lead Software Engineer<\/strong>/g, 
            `<strong>${extractedTitle}</strong>`
        );
        
        return tailoredResume;
    }

    console.log('Tailoring resume for specific JD using Gemini...');
    const prompt = `
    You are an expert Technical Resume Writer. Your task is to AGGRESSIVELY tailor the provided Master Resume to perfectly match the provided Job Description (JD) to pass ATS systems.

    Job Description:
    ${jobDescription}

    Master Resume (HTML format):
    ${masterResume}

    INSTRUCTIONS:
    1. REWRITE the "Summary" section to explicitly highlight the exact keywords, job title, and core technologies requested in the JD. Make it sound like the candidate is the perfect fit for this specific role.
    2. REORDER and MODIFY the "Skills" section. Place the exact skills mentioned in the JD at the very beginning of the list.
    3. TWEAK the bullet points under "Experience". If the JD emphasizes certain aspects (like microservices, performance tuning, specific APIs), rewrite the candidate's existing bullets to emphasize those exact aspects using the JD's terminology. Do NOT hallucinate new jobs or fake years of experience, but reframe existing experience to match the JD's language.
    4. You MUST output the final result in pure HTML format that exactly matches the structure and CSS styling of the original Master Resume provided. DO NOT wrap it in markdown code blocks (\`\`\`html). Just return the raw HTML.
    `;

    try {
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash-latest" });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        
        let content = response.text();
        if (content.startsWith('\`\`\`html')) {
            content = content.replace(/\`\`\`html\n?/, '').replace(/\`\`\`$/, '');
        }
        return content;
    } catch (error) {
        console.error('Error generating tailored resume with Gemini:', error);
        throw error;
    }
}

/**
 * Step 2: Convert Markdown to ATS-Friendly PDF
 */
async function createAtsPdf(markdownContent, outputPath) {
    console.log(`Generating PDF at ${outputPath}...`);
    
    // Parse markdown (if any is left) to HTML
    const htmlContent = marked.parse(markdownContent);
    
    // Inject exact CSS to match the user's desired formatting
    const styledHtml = `
    <!DOCTYPE html>
    <html>
    <head>
        <style>
            body { 
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
                font-size: 11.5px; 
                line-height: 1.4; 
                color: #000; 
                margin: 0;
                padding: 0;
            }
            h1 { font-size: 28px; font-weight: bold; margin-bottom: 5px; text-align: center; }
            h2 { 
                font-size: 15px; 
                font-weight: normal; 
                border-bottom: 1px solid #000; 
                margin-top: 15px; 
                margin-bottom: 8px; 
                padding-bottom: 2px; 
            }
            ul { margin-top: 3px; margin-bottom: 10px; padding-left: 20px; }
            li { margin-bottom: 3px; }
            p { margin-top: 0; margin-bottom: 8px; }
            table { width: 100%; border-collapse: collapse; }
            td { padding: 0; vertical-align: top; }
            strong { font-weight: 600; }
        </style>
    </head>
    <body>
        ${htmlContent}
    </body>
    </html>
    `;

    // Use Puppeteer to generate a pixel-perfect PDF
    // Reusing the existing browser instance is much faster than launching a new one
    // We will launch a lightweight, headless browser just for PDF generation
    const pdfBrowser = await puppeteer.launch({ 
        headless: "new", // Use the new, faster headless mode
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu']
    });
    
    try {
        const page = await pdfBrowser.newPage();
        
        // We don't need to wait for network idle, just for the HTML to be parsed
        await page.setContent(styledHtml, { waitUntil: 'domcontentloaded' });
        
        await page.pdf({ 
            path: outputPath, 
            format: 'A4', 
            printBackground: true,
            margin: { top: '40px', bottom: '40px', left: '40px', right: '40px' }
        });
        
        console.log("PDF created successfully.");
    } catch (err) {
        console.error("Error creating PDF:", err);
    } finally {
        await pdfBrowser.close();
    }
    
    return outputPath;
}

/**
 * Step 3: Automate Naukri Application Process
 */
async function automateNaukri() {
    console.log('Starting Naukri Automation...');
    
    // Read Master Resume
    let masterResumeText = '';
    try {
        masterResumeText = fs.readFileSync(config.masterResumePath, 'utf8');
    } catch (error) {
        console.error(`Could not read master resume at ${config.masterResumePath}. Please create it.`);
        return;
    }

    // Setup Puppeteer Stealth to bypass Google's bot detection
    puppeteer.use(StealthPlugin());

    // Launch browser (headless: false so you can see it)
    const browser = await puppeteer.launch({ 
        headless: false,
        protocolTimeout: 120000, // Increased to 2 minutes to prevent Network.enable timeouts
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-blink-features=AutomationControlled',
            '--window-size=1280,800',
            '--disable-dev-shm-usage', // Helps with memory issues on Windows
            '--disable-accelerated-2d-canvas',
            '--disable-gpu',
            '--disable-extensions', // Disable extensions to speed up launch
            '--disable-background-networking',
            '--disable-background-timer-throttling',
            '--disable-backgrounding-occluded-windows',
            '--disable-breakpad',
            '--disable-component-extensions-with-background-pages',
            '--disable-features=TranslateUI,BlinkGenPropertyTrees',
            '--disable-ipc-flooding-protection',
            '--disable-renderer-backgrounding',
            '--enable-features=NetworkService,NetworkServiceInProcess',
            '--force-color-profile=srgb',
            '--metrics-recording-only',
            '--mute-audio'
        ],
        defaultViewport: null
    });
    const page = await browser.newPage();

    // Set a realistic user agent
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36');

    try {
        // 1. Login to Naukri
        console.log('Logging in to Naukri...');
        await page.goto('https://www.naukri.com/nlogin/login', { waitUntil: 'networkidle2' });
        
        console.log('\n=========================================================');
        console.log('⚠️ MANUAL LOGIN REQUIRED ⚠️');
        console.log('Please use the opened browser window to log in to Naukri.');
        console.log('You can click "Sign in with Google" or use your email/password.');
        console.log('The script will wait up to 90 seconds for you to log in...');
        console.log('=========================================================\n');
        
        // Wait for the user to log in. We assume login is successful when the URL changes 
        // away from the login page, or we just wait a maximum of 90 seconds.
        try {
            await page.waitForFunction(() => {
                return !window.location.href.includes('/nlogin/login');
            }, { timeout: 90000 });
            console.log('✅ Login detected! Proceeding to search...');
            // Give it a few seconds to fully load the dashboard
            await new Promise(r => setTimeout(r, 5000));
        } catch (e) {
            console.log('⏳ 90 seconds passed. Proceeding to search assuming you are logged in...');
        }

        // 2. Search for Jobs
        // Added experience parameter to the URL
        // We MUST encode the search query properly to ensure Naukri only shows .NET jobs
        const exactSearchQuery = '"ASP.NET" OR ".NET Core" OR "C#" OR "Angular"';
        const encodedJobTitle = encodeURIComponent(exactSearchQuery);
        const encodedLocation = encodeURIComponent(config.location);
        const searchUrl = `https://www.naukri.com/jobs-in-${config.location}?k=${encodedJobTitle}&experience=${config.experience}`;
        
        console.log(`Navigating to search URL: ${searchUrl}`);
        await page.goto(searchUrl, { waitUntil: 'networkidle2' });
        
        // Wait for the job cards to load on the page
        console.log('Waiting for job listings to load...');
        try {
            await page.waitForSelector('.srp-jobtuple-wrapper', { timeout: 15000 });
        } catch (e) {
            console.log('Could not find job cards with new selector, trying old selector...');
            await page.waitForSelector('article.jobTuple', { timeout: 10000 }).catch(() => {});
        }
        
        await new Promise(r => setTimeout(r, 3000)); // Extra buffer for dynamic content

        // 3. Loop through job cards
        // Naukri recently updated their DOM, so we check for both old and new selectors
        let jobCards = await page.$$('.srp-jobtuple-wrapper');
        if (jobCards.length === 0) {
            jobCards = await page.$$('article.jobTuple');
        }
        
        console.log(`Found ${jobCards.length} jobs on the page. Processing up to 10 successful applications...`);
        
        // Setup application log
        const logStream = fs.createWriteStream('application_log.csv', { flags: 'a' });
        if (!fs.existsSync('application_log.csv') || fs.statSync('application_log.csv').size === 0) {
            logStream.write('Company Name,Role,Date,Status\n');
        }

        // Process jobs until we hit 10 successful applications or run out of jobs on the page
        let appliedCount = 0;
        for (let i = 0; i < jobCards.length; i++) {
            if (appliedCount >= 10) {
                console.log("\n✅ Reached target of 10 applications! Stopping.");
                break;
            }
            
            console.log(`\n--- Processing Job ${i + 1} (Applied so far: ${appliedCount}/10) ---`);
            const card = jobCards[i];
            
            // Get job title and company for logging
            // Naukri changed their DOM structure, we need to check multiple selectors
            const titleElement = await card.$('a.title') || await card.$('.title');
            const companyElement = await card.$('a.subTitle') || await card.$('.comp-name');
            
            const role = titleElement ? await page.evaluate(el => el.innerText, titleElement) : 'Unknown Role';
            const company = companyElement ? await page.evaluate(el => el.innerText, companyElement) : 'Unknown Company';
            
            console.log(`Found Role: ${role} at ${company}`);

            // Click to open job in new tab
            if (titleElement) {
                // Get the href attribute directly instead of clicking
                const jobUrl = await page.evaluate(el => el.href, titleElement);
                
                if (!jobUrl) {
                    console.log("Could not extract job URL. Skipping...");
                    continue;
                }

                console.log(`Opening job URL: ${jobUrl}`);
                
                // We don't need to open a whole new tab in the browser visually,
                // we can just navigate the current page or fetch the data.
                // But to be safe with Naukri's bot detection, we'll open a new tab 
                // but with a much shorter timeout.
                let newPage;
                try {
                    newPage = await browser.newPage();
                    await newPage.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36');
                    
                    // Use domcontentloaded instead of networkidle2 to make it much faster
                    await newPage.goto(jobUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
                } catch (e) {
                    console.log('Navigation timeout or error, but proceeding anyway if page loaded partially...');
                }
                
                if (!newPage) continue;
                
                // Explicitly wait for the job description container to appear (shorter timeout)
                try {
                    // Using a very fast wait strategy
                    await newPage.waitForFunction(() => {
                        return document.querySelector('.job-desc') || 
                               document.querySelector('.styles_JDC__1_b_') || 
                               document.querySelector('.job-description') || 
                               document.querySelector('.dang-inner-html') || 
                               document.querySelector('section.job-desc') || 
                               document.querySelector('.styles_job-desc-container__txpYf');
                    }, { timeout: 8000 });
                } catch (e) {
                    console.log('Timeout waiting for specific JD container. Will try body extraction.');
                }

                try {
                    // Scrape JD
                    // Try specific selectors first
                    let jdElement = await newPage.$('.job-desc') || 
                                      await newPage.$('.styles_JDC__1_b_') || 
                                      await newPage.$('.job-description') || 
                                      await newPage.$('.dang-inner-html') ||
                                      await newPage.$('section.job-desc') ||
                                      await newPage.$('.styles_job-desc-container__txpYf');
                    
                    let jdText = '';
                    
                    if (jdElement) {
                        jdText = await newPage.evaluate(el => el.innerText, jdElement);
                    } else {
                        // Fallback: If specific JD container isn't found, grab all text from the main content area
                        console.log('Specific JD container not found, extracting text from main body...');
                        const mainContent = await newPage.$('main') || await newPage.$('#root');
                        if (mainContent) {
                            jdText = await newPage.evaluate(el => el.innerText, mainContent);
                        }
                    }

                    if (!jdText || jdText.trim().length < 50) {
                        console.log('Could not extract meaningful job description, skipping...');
                        try { await newPage.close(); } catch(e) {}
                        continue;
                    }
                    
                    console.log(`Extracted Job Description (${jdText.length} characters). Evaluating match...`);
                    
                    // Evaluate if the job is a strict match
                    const evaluation = await evaluateJobMatch(masterResumeText, jdText);
                    
                    if (!evaluation.isMatch) {
                        console.log(`❌ SKIPPING JOB: ${evaluation.reason}`);
                        const date = new Date().toISOString().split('T')[0];
                        logStream.write(`"${company}","${role}","${date}","Skipped - ${evaluation.reason.replace(/"/g, '""')}"\n`);
                        try { await newPage.close(); } catch(e) {}
                        continue;
                    }
                    
                    console.log(`✅ JOB MATCHES! Reason: ${evaluation.reason}`);
                    console.log('Tailoring resume...');

                    // Tailor Resume
                    const tailoredMd = await tailorResume(masterResumeText, jdText);
                    
                    // Generate PDF
                    const pdfFilename = `Resume_${company.replace(/[^a-zA-Z0-9]/g, '')}_${Date.now()}.pdf`;
                    const pdfPath = path.join(process.cwd(), 'resumes', pdfFilename);
                    
                    // Ensure resumes dir exists
                    if (!fs.existsSync(path.join(process.cwd(), 'resumes'))) {
                        fs.mkdirSync(path.join(process.cwd(), 'resumes'));
                    }
                    
                    await createAtsPdf(tailoredMd, pdfPath);
                    console.log(`Tailored resume saved to ${pdfPath}`);

                    // Click Apply
                    // Note: Puppeteer doesn't support :has-text natively like Playwright
                    // We use evaluate to find the button safely without crashing
                    const applyBtnResult = await newPage.evaluate(() => {
                        const buttons = Array.from(document.querySelectorAll('button'));
                        
                        // Check for "Apply on Company Site" button first
                        const externalApplyBtn = buttons.find(b => 
                            b.innerText.toLowerCase().includes('apply on company site') || 
                            b.innerText.toLowerCase().includes('company website')
                        );
                        
                        if (externalApplyBtn) {
                            return { type: 'external' };
                        }
                        
                        // Check for regular Naukri "Apply" button
                        const applyBtn = buttons.find(b => 
                            b.innerText.trim().toLowerCase() === 'apply' || 
                            b.innerText.trim().toLowerCase() === 'apply now'
                        );
                        
                        if (applyBtn) {
                            applyBtn.click();
                            return { type: 'internal' };
                        }
                        
                        return { type: 'none' };
                    });

                    if (applyBtnResult.type === 'external') {
                        console.log('⏭️ SKIPPING: Job requires applying on external company site.');
                        const date = new Date().toISOString().split('T')[0];
                        logStream.write(`"${company}","${role}","${date}","Skipped - External Apply"\n`);
                        try { await newPage.close(); } catch(e) {}
                        continue; // Move to the next job immediately
                    } else if (applyBtnResult.type === 'internal') {
                        console.log('Clicking Apply button...');
                        await new Promise(r => setTimeout(r, 3000));
                        
                        console.log('NOTE: Manual intervention might be needed here for the specific apply modal.');
                        
                        const date = new Date().toISOString().split('T')[0];
                        logStream.write(`"${company}","${role}","${date}","Applied (Scripted)"\n`);
                        appliedCount++; // Increment successful apply count
                    } else {
                        console.log('Apply button not found or already applied.');
                        const date = new Date().toISOString().split('T')[0];
                        logStream.write(`"${company}","${role}","${date}","Failed - No Apply Button"\n`);
                    }

                } catch (err) {
                    console.error(`Error processing job ${i + 1}:`, err);
                    const date = new Date().toISOString().split('T')[0];
                    logStream.write(`"${company}","${role}","${date}","Failed - Error"\n`);
                } finally {
                    try {
                        if (!newPage.isClosed()) {
                            await newPage.close();
                        }
                    } catch (e) {
                        // Ignore errors when closing the page
                    }
                }
            }
        }
        
        logStream.end();
        console.log('\nFinished processing jobs.');

    } catch (error) {
        console.error('Automation error:', error);
    } finally {
        console.log('Closing browser in 10 seconds...');
        setTimeout(async () => {
            await browser.close();
        }, 10000);
    }
}

// Run the automation
automateNaukri();
