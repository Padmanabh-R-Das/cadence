// What a student can aim for, and what each choice puts into the plan.
// Goals are written as proof someone else could check. "next" is one sitting's work toward it.
(() => {
  // the main aims: id, name, what it means
  const AIMS = [
    ["job", "A strong job", "Projects, an internship, then placements"],
    ["biz", "My own business", "Find a problem, build small, get paid"],
    ["earn", "Earn while I study", "A first paid piece of work, then every month"],
    ["cp", "Competitive programming", "Contests, a rating, ICPC"],
    ["oss", "Open source", "Real contributions, then paid programmes"],
    ["research", "Research", "Read, reproduce, then write a paper"],
    ["study", "GATE or higher studies", "The exam or the applications, on real dates"],
    ["marks", "Excellent marks", "More of each week goes to subjects"],
    ["find", "Not sure yet", "Small tries first, then you choose"],
  ];

  // kinds of work: id, name, proof an employer can check, next step, does the interview test coding problems, practice that goes with it
  const J = (id, name, proof, next, dsa, also) => ({ id, name, proof, next, dsa, also });
  const JOBS = [
    ["Building software", [
      J("sde", "Software engineer, any kind", "two projects other people can open and use, with the code on GitHub", "one step on the project: one feature, one bug or its README", 1, ["core", "git"]),
      J("back", "Backend", "one service with a database, sign-in and tests, running online", "one step on the service: one endpoint, one query or one test", 1, ["sql", "sys"]),
      J("full", "Full stack", "one complete web app that ten people have used", "one step on the app, from the screen to the database", 1, ["sql", "git"]),
      J("front", "Frontend and web", "three polished pages that work on a phone, one of them built from a real design", "one screen or one component, checked on a phone", 1, ["git", "talk"]),
      J("mob", "Mobile apps", "one app on a store or on twenty real phones", "one screen or one crash fixed on a real phone", 1, ["git", "core"]),
      J("game", "Games, AR and VR", "two small games someone else has finished playing", "one level, one mechanic or one bug", 1, ["maths", "git"]),
    ]],
    ["AI and data", [
      J("agent", "AI agents and LLM apps", "one agent that does a real job for someone, with a test set showing how often it fails", "one failure from your test set: find the cause and fix it", 1, ["sys", "read"]),
      J("ml", "Machine learning engineer", "one model trained, served online and watched for mistakes", "one step: clean one part, try one model or write down one result", 1, ["maths", "sql"]),
      J("ds", "Data scientist", "two projects on real data, each with a page on what worked and what didn't", "one question asked of the data, answered with a chart and a sentence", 1, ["sql", "maths"]),
      J("da", "Data analyst", "three reports that answer a real question, one with a live dashboard", "one question answered with SQL and one clear chart", 0, ["sql", "talk"]),
      J("de", "Data engineer", "one pipeline that runs every day without you and says when it breaks", "one step of the pipeline, or one check that catches bad data", 1, ["sql", "linux"]),
    ]],
    ["Systems and security", [
      J("cloud", "Cloud and DevOps", "one app that deploys itself after every change, with the cost written down", "one manual step made automatic", 0, ["linux", "git"]),
      J("sec", "Cyber security", "ten write-ups of practice labs or capture-the-flag tasks you solved", "one practice lab, then three lines on how it was solved", 0, ["linux", "core"]),
      J("emb", "Embedded, IoT and robotics", "two devices that work, each with a video and its code", "one sensor, one motor or one driver working by itself", 0, ["linux", "core"]),
      J("qa", "Testing and automation", "one public project covered by tests that found a real bug", "one test for something that could break", 0, ["git", "sql"]),
    ]],
    ["Other routes", [
      J("quant", "Quant and trading", "a hundred probability and coding interview problems solved, and one small project", "five probability problems, then the mistakes", 1, ["maths", "apt"]),
      J("pm", "Product manager", "two products studied with real users, each with one change you would make and why", "talk to one user, then write down what they did, not what they said", 0, ["talk", "sql"]),
      J("ux", "UI and UX design", "three redesigns, each tested on five people", "one screen redrawn, then tried on one person", 0, ["talk", "read"]),
      J("gov", "Government and PSU", "notices of three employers read: which take a GATE score, which run their own exam", "read one official notice and write down what it asks for", 0, ["apt", "core"]),
    ]],
  ];
  const job = (id) => JOBS.flatMap((g) => g[1]).find((x) => x.id === id);

  // where they want to work: it decides what an "application" sitting looks like
  const PLACES = [
    ["big", "Big tech and product companies", "one timed coding round, or one application with a referral asked for", "These usually start with coding problems, so keep that practice steady."],
    ["start", "Startups", "one short message to a founder, with your project linked", "Many hire on what you have built, so the project comes before everything."],
    ["fin", "Banks and trading firms", "one timed maths or coding test", "Expect speed: maths and coding under a clock."],
    ["serv", "IT services companies", "one timed aptitude and coding test", "They usually hire in large numbers through aptitude and basic coding tests."],
    ["remote", "Remote, for companies abroad", "one public contribution, or one remote application", "Work people can see online matters most here."],
    ["any", "Any good offer", "one application written for that company, or one practice interview", ""],
  ];
  const HAVE = [["proj", "One finished project"], ["two", "Two or more projects"], ["intern", "An internship"], ["res", "A resume that's ready"], ["none", "Nothing yet"]];

  // a business: the same five steps, worded for what is being sold
  const BIZAT = [["none", "No idea yet", 0], ["idea", "I have an idea", 0], ["build", "I'm building it", 1], ["users", "People use it, nobody pays", 3], ["sell", "Someone has paid me", 4]];
  const BIZKIND = [["app", "An app or website"], ["ai", "An AI tool"], ["serv", "A service for clients"], ["cont", "Teaching or content"], ["hw", "A physical product"], ["?", "Not sure yet"]];
  const TALK = ["Five talks where the same problem came up twice", "one talk about what people did last time, no pitching"];
  const BIZ = {
    app: [TALK, ["The smallest version used by five people who aren't friends", "one step on the smallest version, or one more person using it"], ["Ten people who came back the next week without a reminder", "ask one person who stopped using it why"], ["The first customer who pays", "ask one user to pay, and note exactly what they say"], ["Ten paying customers", "one more customer, found the way the last one was"]],
    ai: [TALK, ["The job done by hand for three people, with an AI behind it", "do the job once for one person and note where the AI was wrong"], ["Ten people who came back the next week, and the cost of one use written down", "fix the most common wrong answer"], ["The first customer who pays more than it costs you to run", "ask one user to pay, and note exactly what they say"], ["Ten paying customers", "one more customer, found the way the last one was"]],
    serv: [["Five businesses asked what wastes their time each week", "one conversation with a business, no pitching"], ["One job finished for one client, even at a low price", "one step on the client's job"], ["That result written up with the client's own words", "one line of proof: what changed, in numbers"], ["The first client at your full price", "send two specific offers"], ["Three clients who pay every month", "one more client, found the way the last one was"]],
    cont: [["One subject and one kind of student chosen, after talking to five of them", "one talk with a student about where they get stuck"], ["Ten short lessons published", "one lesson, published the same day"], ["Fifty people who came back for a second lesson", "find the lesson people leave, and redo its start"], ["The first paid class or product", "offer it to three people who already learn from you"], ["Thirty paying students", "one more student, found the way the last one was"]],
    hw: [TALK, ["One rough working piece in someone else's hands for a week", "one part made or one part fixed"], ["Five people using it, with every breakage listed", "fix the thing that broke most"], ["The first one sold for more than it cost to make", "ask one person to pay, and note exactly what they say"], ["Ten sold", "one more sale, found the way the last one was"]],
  };

  const CPNOW = [["new", "No rating yet"], ["n", "Below 1200"], ["p", "1200 to 1399"], ["s", "1400 to 1599"], ["e", "1600 or more"]];
  const CPTO = [["1200", "Codeforces Pupil, 1200", 1], ["1400", "Codeforces Specialist, 1400", 2], ["1600", "Codeforces Expert, 1600", 3], ["1900", "Codeforces Candidate Master, 1900", 4], ["lck", "LeetCode Knight", 0], ["cc5", "CodeChef 5 stars", 0], ["icpc", "ICPC regionals", 0]];
  const OSSAT = [["none", "Never contributed", 0], ["small", "A few small fixes", 2], ["reg", "I contribute regularly", 3]];
  const OSS = [["One project you already use, running on your own computer", "set up one project and read how it is put together"], ["Three small contributions accepted", "one step on one open issue"], ["One bug or feature a maintainer asked you to take", "one step on that change, or one review comment answered"], ["A proposal for a paid programme that a mentor has read", "one section of the proposal, or one question to a mentor"]];
  const RESAT = [["none", "Curious, not started", 0], ["read", "I read papers", 1], ["guide", "I have a guide or lab", 3], ["write", "I'm writing a paper", 4]];
  const RES = [["Ten papers in one narrow area, one page of notes on each", "one paper: what it claims, how it checks it, what you doubt"], ["One published result reproduced by you", "one step of the reproduction, and where your number differs"], ["A professor or lab that has agreed to guide you", "one short, specific mail about their own paper"], ["A first draft someone else has read", "one figure or one paragraph of the draft"], ["The paper sent to a workshop, conference or journal", "one comment on the draft answered"]];

  // higher studies
  const DOORS = [["GATE", "GATE"], ["abroad", "Master's abroad"], ["india", "Master's in India, without GATE"], ["phd", "PhD"]];
  const DOOR = {
    abroad: [["Ten programmes compared on cost, last date and what they ask for", "check one programme on its official page", 0.2], ["The tests your programmes ask for booked and taken", "one timed section of the test, then its mistakes", 0.65], ["Statement, recommenders and transcripts ready", "one paragraph of the statement, or one recommender asked", 1]],
    india: [["Six institutes compared: who takes students without GATE, and how they choose", "check one institute on its official page", 0.2], ["Two old entrance papers or interviews worked through", "one old question set, then its mistakes", 0.65], ["Applications sent, with your best project explained on one page", "one requirement finished", 1]],
    phd: [["Three research areas compared, one chosen", "read one recent paper in one area", 0.2], ["Five possible guides, with one paper of each read", "one paper by a possible guide", 0.6], ["Research statement and recommenders ready", "one paragraph of the statement", 1]],
  };
  const GFOR = [["mtech", "MTech at an IIT or IISc"], ["psu", "A PSU job"], ["gphd", "A PhD"], ["open", "To keep the door open"]];

  // first money. lead: days people usually need before the first payment. An estimate, used only to warn and to space the steps.
  const ROUTES = {
    teach: ["Teach or tutor", "Often the fastest: coding, maths or a school subject", 60, [["One subject, one class level and your rate written down", "write what you can teach, to whom, and for how much"], ["One trial lesson given to a real student", "prepare or give one short trial lesson"], ["Ten parents, juniors or centres asked", "ask two people who might need a tutor"]]],
    campus: ["Paid work on campus", "Teaching assistant, lab or research work, if your college pays", 90, [["Every paid student role in your college listed, with who decides", "ask one senior or one office which student work is paid"], ["One page on what you can do for a lab or course", "one paragraph about a problem that lab or course has"], ["Five professors or offices asked", "ask one person for a short meeting"]]],
    free: ["Freelance or client work", "Websites, scripts or data work for someone who pays", 120, [["One skill chosen and its price checked on real listings", "read five real job posts for one skill and note what they pay for"], ["Three samples someone could judge", "one step on a sample a client would want"], ["Twenty people or listings answered", "send two short, specific offers"]]],
    write: ["Paid technical writing", "Sites and companies that pay for tutorials", 120, [["Five places that pay for articles, with their rules", "find one place that pays and read what it accepts"], ["Three articles on your own page", "one section of an article, with code that runs"], ["Ten article ideas sent to editors", "send one idea with an outline"]]],
    comp: ["Prize contests and hackathons", "Uneven: a bonus, not a salary", 150, [["A calendar of six contests with cash prizes and your free weekends", "add two contests with their dates and rules"], ["Two entered, with something that runs", "one step on the entry"], ["One entry rebuilt from the judges' feedback", "fix one thing a judge pointed at"]]],
    intern: ["Paid internship", "Needs work to show and early applications", 180, [["Twenty places that take students, with their dates", "add three places and their closing dates to your list"], ["One finished piece of work to show, and a one-page resume", "one step on the piece you will show"], ["Thirty targeted applications sent", "send two applications written for that place"]]],
    open: ["Paid open source", "Paid, but only in fixed yearly windows", 240, [["Two projects chosen, both running on your computer", "set up one project and read its open issues"], ["Three contributions accepted", "one step on one open issue"], ["A proposal a mentor has read", "one section of the proposal, or one question to a mentor"]]],
    build: ["Sell something I build", "Slowest to start, can keep paying", 300, [["Five talks where the same problem came up twice", "one talk about what people did last time, no pitching"], ["The smallest version used by five people who aren't friends", "one step on the smallest version"], ["A price asked from ten users", "ask one user to pay"]]],
  };
  const OFFER = [["teach", "Explain a school subject"], ["code", "Write small programs"], ["web", "Build a website"], ["data", "Work with data"], ["des", "Design or edit video"], ["write", "Write clearly"], ["none", "Nothing yet"]];
  // the route that fits the date and what the person can already do
  const routeFor = (days, offer) => { const h = (k) => (offer || []).includes(k); if (days < 110) return "teach"; if (h("web") || h("code") || h("data") || h("des")) return "free"; if (h("write") && days < 300) return "write"; if (h("teach") && days <= 200) return "teach"; return days <= 150 ? "teach" : days <= 300 ? "free" : "intern"; };

  // practice beside coding problems: id, name, the proof, one sitting, days it takes
  const EXTRA = [
    ["sql", "SQL", "Fifty SQL queries written without looking", "five queries on one small database", 75],
    ["core", "OS, databases and networks", "Fifty interview questions on OS, databases and networks answered aloud", "five questions answered aloud, then checked", 120],
    ["sys", "System design", "Five systems drawn and explained in ten minutes each", "draw one system, then say where it breaks", 150],
    ["apt", "Aptitude tests", "Ten timed aptitude papers, the last three at your target", "one timed set of twenty questions, then the mistakes", 90],
    ["talk", "Speaking and interviews", "Six practice interviews, each with one thing fixed", "one question answered aloud and recorded", 90],
    ["git", "Git and GitHub", "Twenty clear commits and one pull request you can explain", "one small change, committed with a clear message", 45],
    ["linux", "Linux and the terminal", "A week of real work done from the terminal", "one everyday task done without the mouse", 60],
    ["maths", "Maths for ML and quant", "Linear algebra, probability and calculus notes in your own words", "one idea, with one worked problem", 150],
    ["read", "Reading other people's code", "Three open projects explained on one page each", "follow one feature through the code, start to end", 120],
  ];
  const EVENTS = [
    ["hack", "Hackathons", "One hackathon finished, with something that runs", "find one on a free weekend, or one step with your team", 120],
    ["icpc", "ICPC", "A team of three that has practised ten old rounds together", "one old round with your team", 150],
    ["ctf", "Security contests (CTF)", "One CTF played to the end, with three write-ups", "one beginner challenge, then its write-up", 120],
    ["kag", "Kaggle", "One Kaggle competition entered, with a notebook you can explain", "one change to your model, and what it did to the score", 120],
  ];
  // answers saved under older names
  const OLD = { job: { Software: "sde", "Data and AI": "ml", "Quant, finance": "quant", "Cyber security": "sec", "Government, PSU": "gov" }, door: { "Master's by application": "india", "PhD, research": "phd" } };
  window.CADAIM = { AIMS, JOBS, job, PLACES, HAVE, BIZAT, BIZKIND, BIZ, CPNOW, CPTO, OSSAT, OSS, RESAT, RES, DOORS, DOOR, GFOR, ROUTES, OFFER, routeFor, EXTRA, EVENTS, OLD };
})();
