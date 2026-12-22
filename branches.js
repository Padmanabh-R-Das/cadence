// The branches a student can pick, grouped the way colleges name them, and the subjects each one usually has.
// Names follow the 2026 JoSAA, COMEDK and university lists. Subjects are a starting point: colleges differ, and students add their own.
(() => {
  const Y = (s) => s.split("|").map((y) => y.split(","));
  // a track is the common core, year by year
  const TRACKS = {
    cse: Y("Programming,Calculus,Linear Algebra,Physics,Digital Logic,Communication Skills|Data Structures,Discrete Maths,Computer Organisation,Object-Oriented Programming,Probability and Statistics,Algorithms,Databases,Microprocessors|Operating Systems,Computer Networks,Theory of Computation,Software Engineering,Compiler Design,Machine Learning,Web Development|Artificial Intelligence,Distributed Systems,Cloud Computing,Cyber Security,Final Year Project"),
    ai: Y("Programming,Calculus,Linear Algebra,Probability,Digital Design,Communication Skills|Data Structures,Statistics,Discrete Maths,Algorithms,Databases,Optimisation,Artificial Intelligence|Machine Learning,Deep Learning,Operating Systems,Computer Networks,Data Mining,Natural Language Processing|Computer Vision,Reinforcement Learning,Big Data,Time Series,Final Year Project"),
    it: Y("Programming,Mathematics,Digital Logic,Web Basics,Communication Skills|Data Structures,Databases,Discrete Maths,Object-Oriented Programming,Computer Organisation,Web Development|Operating Systems,Computer Networks,Software Engineering,Information Security,Cloud Computing|Mobile Development,Data Analytics,Project Management,Final Year Project"),
    maths: Y("Programming,Calculus,Linear Algebra,Discrete Maths,Physics,Communication Skills|Data Structures,Algorithms,Probability and Statistics,Real Analysis,Differential Equations,Numerical Methods,Databases|Operating Systems,Computer Networks,Optimisation,Stochastic Processes,Abstract Algebra,Machine Learning|Cryptography,Mathematical Finance,Deep Learning,Final Year Project"),
    bca: Y("Programming in C,Mathematics,Computer Fundamentals,Digital Logic,English|Data Structures,Databases,Object-Oriented Programming,Operating Systems,Statistics|Computer Networks,Web Development,Java,Software Engineering,Python,Project"),
    mca: Y("Programming,Data Structures,Databases,Computer Networks,Operating Systems,Discrete Maths,Object-Oriented Programming,Software Engineering|Machine Learning,Web Development,Cloud Computing,Information Security,Mobile Development,Major Project"),
    mtech: Y("Advanced Algorithms,Advanced Operating Systems,Advanced Computer Networks,Machine Learning,Advanced Databases,Research Methods|Elective,Seminar,Thesis"),
  };
  // id, name, track, years, what this branch adds in which year, other names people search for
  const GROUPS = [
    ["core", "Computer science and IT", "The general computing branches", [
      ["cse", "Computer Science and Engineering", "cse", 4, {}, "cse cs btech be comps"],
      ["cs", "Computer Science", "cse", 4, {}, "cs"],
      ["ce", "Computer Engineering", "cse", 4, {}, "ce comps comp"],
      ["it", "Information Technology", "it", 4, {}, "it"],
      ["ise", "Information Science and Engineering", "it", 4, { 3: ["Data Mining"] }, "ise is"],
      ["cst", "Computer Science and Technology", "cse", 4, {}, "cst"],
      ["cce", "Computer and Communication Engineering", "cse", 4, { 2: ["Signals and Systems"], 3: ["Digital Communication", "Wireless Networks"] }, "cce"],
      ["se", "Software Engineering", "cse", 4, { 3: ["Software Architecture", "Software Testing"], 4: ["DevOps"] }, "swe"],
    ]],
    ["ai", "AI, machine learning and data", "On its own, or as a CSE specialisation", [
      ["aiml", "AI and Machine Learning", "ai", 4, {}, "cse aiml ai ml ai&ml csm"],
      ["ai", "AI and Data Science", "ai", 4, {}, "cse aids ai ds ai&ds aid data engineering"],
      ["pai", "Artificial Intelligence", "ai", 4, {}, "cse ai csai"],
      ["ds", "Data Science", "ai", 4, { 3: ["Data Visualisation"] }, "cse ds csd data science and engineering dse"],
      ["dsai", "Data Science and AI", "ai", 4, {}, "dsai data science artificial intelligence"],
      ["da", "Data Science and Analytics", "ai", 4, { 3: ["Data Visualisation"] }, "cse dsa data analytics"],
      ["bda", "Big Data Analytics", "ai", 4, { 3: ["Big Data", "Data Visualisation"] }, "cse cbd big data"],
      ["rob", "AI and Robotics", "ai", 4, { 2: ["Microprocessors"], 3: ["Control Systems", "Robotics"] }, "robotics automation"],
    ]],
    ["spec", "CSE with another specialisation", "Security, cloud, IoT, games, design", [
      ["cy", "Cyber Security", "cse", 4, { 3: ["Cryptography", "Network Security"], 4: ["Ethical Hacking", "Digital Forensics"] }, "cse cybersecurity information security"],
      ["iot", "Internet of Things", "cse", 4, { 3: ["Embedded Systems", "Sensors and IoT"], 4: ["Edge Computing"] }, "cse iot"],
      ["iotcb", "IoT, Cyber Security and Blockchain", "cse", 4, { 3: ["Embedded Systems", "Cryptography"], 4: ["Blockchain", "Network Security"] }, "cse iot csbt iotcsbt"],
      ["cc", "Cloud Computing", "cse", 4, { 3: ["Cloud Computing", "Virtualisation"], 4: ["DevOps"] }, "cse cloud"],
      ["bc", "Blockchain", "cse", 4, { 3: ["Cryptography", "Blockchain"], 4: ["Smart Contracts"] }, "cse block chain"],
      ["fs", "Full Stack Development", "cse", 4, { 2: ["Web Development"], 3: ["Backend Development", "Mobile Development"] }, "cse fullstack software development"],
      ["devops", "DevOps", "cse", 4, { 3: ["Cloud Computing", "DevOps"] }, "cse"],
      ["game", "Gaming, AR and VR", "cse", 4, { 3: ["Computer Graphics", "Game Development"], 4: ["Virtual Reality"] }, "cse game augmented virtual reality"],
      ["hci", "Human Computer Interaction", "cse", 4, { 2: ["Design Basics"], 3: ["Human Computer Interaction", "Computer Graphics"] }, "cse hci gaming technology ux ui"],
      ["csd", "Computer Science and Design", "cse", 4, { 1: ["Design Basics"], 2: ["Interaction Design"], 3: ["Human Computer Interaction", "Computer Graphics"] }, "csd design ux ui"],
      ["qc", "Quantum Computing", "cse", 4, { 3: ["Quantum Mechanics", "Quantum Computing"] }, "cse quantum"],
    ]],
    ["mix", "Computing joined with another subject", "Maths, business, electronics, biology", [
      ["mnc", "Mathematics and Computing", "maths", 4, {}, "mnc m&c mac applied maths csam"],
      ["stat", "Statistics and Computing", "maths", 4, { 3: ["Regression", "Statistical Inference"] }, "statistics data"],
      ["csbs", "Computer Science and Business Systems", "cse", 4, { 1: ["Economics"], 2: ["Operations Research"], 3: ["Financial Management", "Marketing"], 4: ["Business Analytics"] }, "csbs business tcs"],
      ["ecs", "Electronics and Computer Engineering", "cse", 4, { 1: ["Basic Electronics"], 2: ["Signals and Systems", "Analog Circuits"], 3: ["Embedded Systems"] }, "ecs ecm electronics computer science ece electrical"],
      ["bio", "Bioinformatics", "cse", 4, { 1: ["Biology"], 2: ["Genetics"], 3: ["Bioinformatics"] }, "computational biology biosciences csb bi"],
      ["econ", "Computer Science and Economics", "cse", 4, { 1: ["Microeconomics"], 2: ["Macroeconomics"], 3: ["Econometrics"] }, "csec economics"],
    ]],
    ["deg", "BCA, BSc, MCA, MTech and others", "Computing degrees other than a 4-year BTech or BE", [
      ["bca", "BCA", "bca", 3, {}, "bca bachelor applications"],
      ["bcad", "BCA in AI or Data Science", "bca", 3, { 2: ["Statistics"], 3: ["Machine Learning", "Data Visualisation"] }, "- bca ai ds"],
      ["bsc", "BSc Computer Science", "bca", 3, { 2: ["Discrete Maths", "Algorithms"] }, "bsc cs hons"],
      ["bsit", "BSc IT", "bca", 3, { 3: ["Information Security"] }, "bsc information technology"],
      ["bsds", "BSc or BS in Data Science", "ai", 3, {}, "bsc ds bs data science"],
      ["dip", "Diploma in Computer Engineering", "bca", 3, { 1: ["Physics"], 3: ["Microprocessors"] }, "polytechnic diploma"],
      ["mca", "MCA", "mca", 2, {}, "mca master applications"],
      ["msc", "MSc Computer Science or IT", "mca", 2, { 1: ["Algorithms", "Theory of Computation"] }, "msc cs it"],
      ["mtc", "MTech in Computer Science", "mtech", 2, {}, "mtech me cse masters"],
      ["mta", "MTech in AI or Data Science", "mtech", 2, { 1: ["Deep Learning", "Statistics"] }, "mtech ai ds masters"],
      ["dual", "5-year integrated or dual degree", "cse", 5, {}, "integrated mtech idd dual btech mtech mba"],
    ]],
  ];
  const all = GROUPS.flatMap(([g, , , l]) => l.map(([id, name, track, len, more, also]) => ({ id, name, track, len, more, also, g })));
  const find = (id) => all.find((b) => b.id === id);
  // the subjects of a branch by year: its own additions come first, then the rest of its track
  const years = (b) => { const own = new Set(Object.values(b.more || {}).flat()); return TRACKS[b.track].map((y, i) => [...((b.more || {})[i + 1] || []), ...y.filter((n) => !own.has(n))]); };
  // typing "cse ai ml", "AI&ML" or "cyber" finds the branch; words every branch shares are ignored
  const SKIP = new Set("and in of the with engineering engg specialisation specialization specialized branch hons honours degree iiit iit nit college be".split(" "));
  const short = (t) => t.replace(/artificial intelligence/g, "ai").replace(/machine learning/g, "ml").replace(/data science/g, "ds").replace(/computer science/g, "cse").replace(/cse and cse/g, "cse");
  const words = (t) => t.replace(/&/g, " ").replace(/\bb\.?\s?(tech|e)\b\.?/g, " ").split(/[^a-z0-9]+/).filter((w) => w && !SKIP.has(w));
  all.forEach((b, i) => { const n = b.name.toLowerCase(); b.hay = new Set([...words(n), ...words(short(n)), ...words(b.also)]); b.nick = b.also.split(" ")[0] === "cse" && b.id !== "cse" ? "" : b.also.split(" ")[0]; b.at = i; });
  const hits = (q) => q.length ? all.map((b) => { let n = b.nick === q.join("") ? 6 : 0; for (const w of q) { if (b.hay.has(w)) n += 2; else if ([...b.hay].some((x) => x.startsWith(w))) n += 1; else return null; } return [n - words(b.name.toLowerCase()).length / 8 - b.at / 200, b]; }).filter(Boolean) : [];
  const search = (t) => { t = String(t || "").toLowerCase(); const best = new Map(); for (const [n, b] of [...hits(words(t)), ...hits(words(short(t)))]) if (!best.has(b) || best.get(b) < n) best.set(b, n); return [...best].sort((x, y) => y[1] - x[1]).map((x) => x[0]); };
  const NEAR = [["cse", "Computer science", "Core computing subjects"], ["ai", "AI or data", "More statistics and machine learning"], ["it", "IT", "More web and networks"], ["maths", "Maths and computing", "More pure maths"], ["bca", "BCA or BSc", "The 3-year style"], ["mca", "MCA or MSc", "The 2-year style"]];
  window.CADBR = { GROUPS, NEAR, find, years, search };
})();
