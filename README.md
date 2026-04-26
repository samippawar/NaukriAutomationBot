# Naukri Automation Bot

An automated job application bot that searches Naukri.com for relevant software engineering roles, evaluates if the job matches your core skills, dynamically tailors your resume to the specific Job Description using AI (Gemini), generates an ATS-friendly PDF, and attempts to apply.

## Features
- **Smart Search:** Uses boolean search logic on Naukri to find highly specific roles (e.g., `.NET`, `C#`, `Angular`).
- **AI Job Filtering:** Uses Google's Gemini AI to read the Job Description and reject jobs that require mandatory skills you don't have (like Java or Python).
- **AI Resume Tailoring:** Uses Gemini to rewrite your Professional Summary, reorder your Skills, and tweak your Experience bullet points to perfectly match the JD.
- **ATS-Friendly PDF Generation:** Converts the tailored HTML resume into a clean, pixel-perfect, single-column PDF using Puppeteer.
- **Automated Application:** Loops through job cards, skips external applications, and attempts to click the "Apply" button on Naukri.
- **Application Logging:** Tracks every application (Company Name, Role, Date, Status) in a CSV file.

## Prerequisites
- Node.js installed
- A Naukri.com account
- A free Google Gemini API Key (from [Google AI Studio](https://aistudio.google.com/app/apikey))

## Setup
1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file in the root directory with the following variables:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   NAUKRI_EMAIL=your_email@example.com
   NAUKRI_PASSWORD=your_password
   MASTER_RESUME_PATH=./master_resume.txt
   JOB_TITLE="ASP.NET" OR ".NET Core" OR "C#" OR "Angular"
   LOCATION=Mumbai,Pune
   EXPERIENCE=5
   EXPECTED_CTC=2300000
   NOTICE_PERIOD=30 Days
   ```
4. Update `master_resume.txt` with your actual resume content in HTML format.

## Usage
Run the script:
```bash
node index.js
```

When the browser opens, you will have 90 seconds to manually complete the Google Sign-In or Captcha on Naukri. Once logged in, the script will automatically take over and start applying!

## Disclaimer
This tool is for educational purposes. Use web automation responsibly and in accordance with the terms of service of the websites you are interacting with.