# AI Emissions Tracker

Estimates a company's greenhouse gas emissions from the AI tools it uses, following the Watershed (2026) method.

**Who it's for:** clients of a sustainability consultant, usually with the consultant's help.

**How to open it:** https://add0794.github.io/ai-emissions-tracker/ (nothing to install).

**How to use it:**
1. Enter the company and the reporting period.
2. Add each AI tool: its spend (for the whole period or per month), any token figures the provider shows (a total, or input and output), and where the numbers came from. Or import files: billing or usage exports (CSV or Excel), or the fill-in template the app provides.
3. Decide on any tool in **Needs a decision** (All AI, Partly AI or No AI).
4. Check **Your data**: every tool is listed under Counted or Left out with its spend, tokens and tCO2e. Edit or remove typed entries there, set where token tools run, or download the list as an Excel file (Counted and Left out tabs).
5. Read **Results** and the drafted **Report**, each with the methodology, and use **Download PDF** to share them.

The running total shows near the top as you type.

**Saving work:** entries are kept in this browser on this computer, so a refresh loses nothing. **Save client file** saves a client's work as a file you can keep, back up and reopen later with **Open client file**. **Start a new client** clears the screen; on a shared computer, use it when you finish.

**Privacy:** all calculation happens in your browser. Nothing is uploaded to a server: entries and imported files stay on the computer they were entered on, and never reach whoever shared the page or the person who published it. The only way someone else gets the data is if it's sent to them: the file itself, a client file, or by entering it on their computer. The site host can see that the page was opened, not what was typed or imported. Client files (`*.ai-emissions.json`) and client spreadsheets are kept out of git.

## For developers
- `index.html` (top level): forwards the web link to `app/`.
- `app/`: what runs in the browser. `factors.js` holds the emission factors, `calc.js` the calculation, `importer.js` reads entries and files, `library.js` lists known tools (with default regions where the vendor publishes them), `report.js` drafts the report and methodology, `storage.js` keeps work in the browser and in client files, `export.js` and `xlsx.js` write the data download and the fill-in template.
- `test/`: unit tests. Run them with `npm test` (needs Node 18 or later; nothing to install).
- To try the app locally: `npm start` (uses `scripts/serve.py`, which is kept on this computer only and not in git), open http://localhost:8123/app/, and click **Try the demo**. It loads Harbor & Pine Studio, a made-up company, from the sample files in `test/samples/` (Jan 1 to Dec 31 2026, 3.03 tCO2e). The button reads those files, so keep their names in step with `DEMO` in `app/app.js`.
- Scope is in **Brief**, below.

## Brief

**What it is:** A web page that estimates a company's greenhouse gas emissions from AI tools, using the Watershed method (2026). It replaces an earlier, manual 13-tab spreadsheet.

**Who it's for:** Clients of a sustainability consultant. The consultant usually helps them fill it in. (Final decision on who uses it is still open.)

**Where and when:** At a desk or in a working session with the client, often on a shared screen.

**The one thing it must do well:** Numbers in, total out. Most token figures come from a provider's usage page or chart, and spend is often one number for the year, so typing them in is the main way; files (CSV or Excel exports, or the fill-in template) are the second. The result is a defensible total by tool, shown as a range.

**After that, in order:**
1. Classify tools automatically from a maintained library, and flag the ones that need a decision.
2. Choose emission factors automatically, from the tier, provider type and where the models run.
3. One list of tools (Counted and Left out) in place of separate inventory, collection and calculation tabs.
4. Draft the report: a headline, a summary for finance, data to request, an action plan, limits and the methodology. Share it as a PDF.
5. Record where each number came from.

**What it won't do (first version):** No accounts or saving online (client files are saved on the user's own computer). No live connections to vendor consoles. No non-AI emissions. No market-based factors.

**How people get it:** A web link, hosted as a static page.

**Data:** Only the client's own spend and usage figures. All calculation happens in their browser, and nothing is uploaded to a server.

## Licence
Apache License 2.0, see [LICENSE](LICENSE). Not affiliated with, or endorsed by, Watershed, Ember, the U.S. EPA or any AI provider named in the app.
