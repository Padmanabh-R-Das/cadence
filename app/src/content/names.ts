// Students write "DSA", "Maths 1" or "Engg. Physics", and the topic lists have one name each. This file knows which means which.
// Where a name can mean two subjects, or nothing fits, it says so. A wrong list is worse than none.

/** Other names of each list. Those after "~" are close but not the same everywhere, so the student is asked to check the topics. */
const ALSO: Record<string, string> = {
  Programming:
    'pps, psp, programming for problem solving, problem solving and programming, problem solving through programming, computer programming, introduction to programming, structured programming, programming and problem solving, programming fundamentals, computer programming and problem solving',
  'Programming in C': 'c programming, c language, c, programming with c, c programming language, programming using c',
  'Data Structures':
    'ds, data structure, data structures using c, data structures in c, data structures with c, linear and non linear data structures ~ dsa, data structures and algorithms, data structures and algorithm, data structure and algorithm, data structure and algorithms',
  Algorithms:
    'daa, ada, aoa, algo, algos, algorithm, design and analysis of algorithms, design and analysis of algorithm, analysis and design of algorithms, algorithm design, algorithm design and analysis, analysis of algorithms, design of algorithms',
  'Discrete Maths':
    'dms, discrete mathematics, discrete math, discrete, discrete structures, discrete mathematical structures, discrete mathematics structures, dmgt, discrete mathematics and graph theory, mfcs, mathematical foundations of computer science, mathematical foundation of computer science',
  'Computer Organisation':
    'coa, co, cao, ca, computer organisation and architecture, computer architecture and organisation, computer architecture, computer system architecture, computer organisation and design',
  'Digital Logic':
    'dld, dlcd, stld, digital logic design, digital electronics, digital logic circuits, switching theory and logic design, digital logic and circuits, digital circuits, digital principles',
  'Digital Design':
    'dd, dsd, digital system design, digital systems design, digital systems, digital design and verilog',
  'Operating Systems': 'os, operating system, principles of operating systems, operating system concepts',
  Databases:
    'db, dbms, rdbms, database, database management system, database management systems, database management, database systems, database system, relational database management system, relational databases, database design, database engineering',
  'Computer Networks':
    'cn, computer network, computer networking, networking, networks, ccn, dccn, data communication and computer networks, data communications and networking, data communication and networking, computer communication networks, computer communication and networks',
  'Theory of Computation':
    'toc, flat, tafl, automata, automata theory, theory of automata, formal languages and automata theory, theory of automata and formal languages, automata and formal languages, formal languages, theory of computing, automata theory and formal languages, automata and compiler design',
  'Compiler Design': 'compilers, compiler, compiler construction, principles of compiler design',
  'Object-Oriented Programming':
    'oop, oops, oopm, oopj, object oriented, object oriented programming system, object oriented programming systems, object oriented programming concepts, object oriented programming using c++, object oriented programming with c++, object oriented programming in c++, object oriented programming using java, object oriented programming with java, object oriented programming through java, object oriented programming in java ~ c++, cpp, c++ programming, programming in c++',
  'Software Engineering': 'se, sepm, software engineering principles, software engineering and project management',
  Calculus:
    'engineering calculus, differential and integral calculus, single and multivariable calculus ~ multivariable calculus, vector calculus, advanced calculus',
  'Linear Algebra': 'la, matrices and linear algebra, linear algebra and matrices, matrix theory, matrix algebra',
  Probability:
    'applied probability, probability theory, probability and random variables, probability and random processes, prp, introduction to probability theory',
  Statistics: 'stats, applied statistics, mathematical statistics, statistical methods, statistics for data science',
  'Probability and Statistics':
    'p&s, pns, prob and stats, probability statistics, statistics and probability, applied probability and statistics, probability and statistics for engineers',
  Physics:
    'phy, engineering physics, applied physics, physics for engineers, physics for computer science ~ physics 1, engineering physics 1, modern physics',
  'Artificial Intelligence': 'ai',
  'Machine Learning': 'ml, machine learning techniques',
  'Deep Learning': 'dl, neural networks and deep learning, deep neural networks',
  'Web Development':
    'wt, wd, iwp, fsd, web technology, web technologies, web programming, internet and web programming, web design, web design and development, full stack, full stack development, full stack web development',
  Microprocessors:
    'mp, mpmc, mpi, mpca, microprocessor, microprocessors and microcontrollers, microprocessor and microcontroller, microcontrollers, microprocessors and interfacing',
  'Distributed Systems': 'distributed computing, distributed system',
  'Cloud Computing': 'cloud, cloud technologies, cloud computing and virtualisation',
  'Cyber Security': 'cybersecurity, cyber sec, cyber security and laws',
  Optimisation: 'optimisation techniques, optimisation methods, mathematical optimisation, convex optimisation',
  'Data Mining':
    'dwm, dwdm, dmw, dmdw, data mining and warehousing, data warehousing and data mining, data warehousing and mining, data mining and data warehousing',
  'Natural Language Processing': 'nlp',
  'Computer Vision': 'cv',
  'Reinforcement Learning': 'rl',
  'Big Data': 'bda, big data analytics, big data technologies, big data engineering',
  'Time Series': 'tsa, time series analysis, time series forecasting',
  Mathematics:
    ' ~ maths, math, engineering maths, engineering mathematics, engineering math, applied maths, applied mathematics, basic mathematics',
  'Information Security': 'infosec, information system security, information and network security',
  'Mobile Development':
    'mad, mobile application development, mobile app development, android, android development, android programming, mobile computing and app development',
  'Data Analytics': 'data analysis, data analytics with python',
  'Differential Equations': 'ode, ordinary differential equations, ordinary and partial differential equations',
  'Numerical Methods': 'nm, numerical analysis, numerical techniques, computer oriented numerical methods',
  'Stochastic Processes': 'random processes, stochastic process',
  'Abstract Algebra': 'modern algebra',
  Cryptography: 'crypto, applied cryptography',
  Java: 'java programming, core java, programming in java',
  Python: 'python programming, programming in python, programming with python, pp',
  'Signals and Systems': 'signals, signals and system, signal and systems',
  'Digital Communication': 'digital communications, digital communication systems',
  'Wireless Networks': 'wireless communication, wireless and mobile networks',
  'Software Testing': 'stqa, st, software testing and quality assurance',
  DevOps: 'dev ops',
  'Data Visualisation': 'dv, data viz',
  'Control Systems': 'control system, control engineering',
  'Embedded Systems': 'embedded system, embedded systems design',
  'Sensors and IoT': 'iot, internet of things, internet of things and sensors',
  Blockchain: 'blockchain technology, blockchain technologies, block chain',
  Virtualisation: 'virtualisation and containers',
  'Computer Graphics': 'cg, computer graphics and multimedia',
  'Human Computer Interaction': 'hci',
  'Quantum Computing': 'qc, quantum computation',
  Economics: 'eco, economics for engineers ~ engineering economics, managerial economics',
  'Operations Research': 'operation research',
  'Basic Electronics':
    'basic electronics engineering, elements of electronics, electronics, basic electronic engineering',
  'Analog Circuits': 'analog electronics, analog electronic circuits',
  Biology: 'biology for engineers, bio, engineering biology',
  'Engineering Maths 1':
    ' ~ m1, em1, maths 1, math 1, mathematics 1, engineering mathematics 1, engineering math 1, applied mathematics 1, applied maths 1, calculus and linear algebra, linear algebra and calculus, matrices and calculus',
  'Engineering Maths 2':
    ' ~ m2, em2, maths 2, math 2, mathematics 2, engineering mathematics 2, engineering math 2, applied mathematics 2, applied maths 2, differential equations and vector calculus, ordinary differential equations and vector calculus, differential equations and complex analysis',
  'Engineering Maths 3':
    ' ~ m3, em3, maths 3, math 3, mathematics 3, engineering mathematics 3, engineering math 3, applied mathematics 3, applied maths 3, transforms and partial differential equations, tpde',
  'Engineering Maths 4':
    ' ~ m4, em4, maths 4, math 4, mathematics 4, engineering mathematics 4, engineering math 4, applied mathematics 4, applied maths 4',
  'Basic Electrical and Electronics':
    'beee, basic electrical and electronics engineering, basic electrical and electronic engineering, electrical and electronics engineering, fundamentals of electrical and electronics engineering, elements of electrical and electronics engineering ~ bee, basic electrical engineering, basic electrical, elements of electrical engineering',
  'Engineering Chemistry': 'chem, chemistry, applied chemistry, chemistry for engineers',
  'Environmental Studies':
    'evs, environmental science, environmental sciences, environment studies, environmental science and engineering, environmental engineering, environmental science and sustainability, environment and sustainability',
  'Engineering Graphics':
    'eg, egd, engineering drawing, engineering graphics and design, engineering drawing and graphics, engineering drawing and cad, computer aided engineering graphics',
  'Engineering Mechanics': 'applied mechanics',
  'Communication Skills':
    'professional communication, technical communication, business communication, soft skills, communication skill, professional communication skills, effective communication',
  English:
    'communicative english, technical english, functional english, english communication, english for engineers, professional english, english language',
  'Project Management': 'software project management, spm',
  'Research Methods': 'research methodology, rm, research methodology and ipr',
  'Data Science Basics':
    'data science, fds, introduction to data science, foundations of data science, fundamentals of data science, basics of data science, principles of data science',
  'Constitution of India': 'coi, indian constitution, constitution',
  'Human Values':
    'uhv, universal human values, human values and ethics, human values and professional ethics, uhv 2, universal human values 2',
  'Principles of Management': 'pom, management, engineering management, principles and practice of management',
};
/** Names that mean different subjects in different colleges. */
const EITHER: Record<string, string[]> = {
  dm: ['Discrete Maths', 'Data Mining'],
  cd: ['Compiler Design'],
  cc: ['Cloud Computing', 'Compiler Design'],
  de: ['Digital Logic', 'Differential Equations'],
  dc: ['Digital Communication', 'Distributed Systems', 'Computer Networks'],
  es: ['Environmental Studies', 'Embedded Systems'],
  is: ['Information Security'],
  or: ['Operations Research'],
  ps: ['Probability and Statistics', 'Programming'],
  ss: ['Signals and Systems'],
  cs: ['Cyber Security', 'Control Systems', 'Communication Skills'],
  em: ['Engineering Mechanics', 'Engineering Maths 1'],
  aiml: ['Artificial Intelligence', 'Machine Learning'],
  'artificial intelligence and machine learning': ['Artificial Intelligence', 'Machine Learning'],
  cns: ['Cryptography', 'Network Security'],
  'cryptography and network security': ['Cryptography', 'Network Security'],
  'network security and cryptography': ['Cryptography', 'Network Security'],
  be: ['Basic Electronics', 'Basic Electrical and Electronics'],
  'data science and machine learning': ['Data Science Basics', 'Machine Learning'],
  'web and mobile development': ['Web Development', 'Mobile Development'],
};
const ROMAN: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4' };

/** One spelling for a name: "Engg. Maths - II" becomes "engineering maths 2". */
export const plainName = (t: string) =>
  t
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/&/g, ' and ')
    .replace(/\be(?:ngg|ng|ngr|nggn|ngineer)\b\.?/g, 'engineering')
    .replace(/\bintro\b\.?/g, 'introduction')
    .replace(/\bmgmt\b\.?/g, 'management')
    .replace(/\bprog\b\.?/g, 'programming')
    .replace(/\bcomp\b\.?/g, 'computer')
    .replace(/\b(organ|optim|virtual|visual)iz/g, '$1is')
    .replace(/[^a-z0-9+#]+/g, ' ')
    .replace(/ (i|ii|iii|iv)$/, (x) => ' ' + ROMAN[x.trim()])
    .replace(/\b(maths?|mathematics|m|em|physics) ?(\d)$/, '$1 $2')
    .trim()
    .replace(/^(m|em) (\d)$/, '$1$2');

const same = new Map<string, string>(),
  near = new Map<string, string>();
for (const [n, l] of Object.entries(ALSO)) {
  const [a, b] = l.split('~');
  for (const x of a.split(',')) if (x.trim()) same.set(plainName(x), n);
  for (const x of (b || '').split(',')) if (x.trim()) near.set(plainName(x), n);
}
/** Words that don't change what a subject is about. */
const EXTRA =
  /\b(theory|basics?|fundamentals?|introduction|introductory|foundations?|concepts?|principles?|elements|essentials?|overview|to|of|an?|the|course|paper|subject|core|elective)\b/g;

export interface Found {
  /** the name of the list, or null when nothing fits */
  name: string | null;
  /** false when colleges differ, so that the topics should be looked over */
  sure: boolean;
  /** what it could mean, when it can mean more than one thing */
  maybe: string[];
  lab: boolean;
}

/** Finds the list that a subject's name means. `lists` maps each list to its short name. */
export function findName(typed: string, lists: Record<string, string>): Found {
  const none: Found = { name: null, sure: false, maybe: [], lab: false };
  let t = plainName(typed.replace(/^\s*[A-Za-z]{2,5}[\s-]?\d{3,4}[A-Za-z]?\b[\s:.)-]*(?=\S)/, '')); // a course code in front
  if (!t) return none;
  const lab = /\b(lab|labs|laboratory|practicals?|workshop)\b/.test(t);
  t = t
    .replace(/\b(lab|labs|laboratory|practicals?|workshop)\b/g, ' ')
    .replace(/ +/g, ' ')
    .trim();
  const names = Object.keys(lists);
  const exact = (x: string): Found | null => {
    const own = names.find((n) => plainName(n) === x) || same.get(x) || names.find((n) => plainName(lists[n]) === x);
    if (EITHER[x])
      return EITHER[x].length > 1 ? { ...none, maybe: EITHER[x] } : { ...none, name: EITHER[x][0], sure: true };
    if (own) return { ...none, name: own, sure: !near.has(x) && !/^Engineering Maths/.test(own) };
    return near.has(x) ? { ...none, name: near.get(x)! } : null;
  };
  const bare = t
    .replace(EXTRA, ' ')
    .replace(/ +/g, ' ')
    .replace(/^and | and$/g, '')
    .trim();
  let hit = exact(t) || (bare && bare !== t ? exact(bare) : null);
  if (!hit && t.length >= 7) {
    // a slip of the finger: one letter in ten may be wrong
    const all = [...names.map((n) => [plainName(n), n]), ...same, ...near].filter(([x]) => x.length >= 7);
    const close = all.filter(([x]) => slips(x, t) <= (t.length > 12 ? 2 : 1)).map(([, n]) => n);
    if (new Set(close).size === 1) hit = { ...none, name: close[0], sure: false };
  }
  if (!hit) {
    // "Applied Machine Learning in Healthcare" holds a known name, but isn't that subject: it is only offered
    const inside = names.filter((n) => plainName(n).includes(' ') && ` ${t} `.includes(` ${plainName(n)} `));
    hit = { ...none, maybe: inside.slice(0, 3) };
  }
  // a lab has experiments of its own, so the theory's topics would be the wrong list
  return lab ? { ...none, lab: true, maybe: hit.name ? [hit.name] : hit.maybe } : hit;
}

/** How many letters differ between two words. */
function slips(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/** Every short or other name that means the same list, for reading typed sentences. */
export const otherNames = (list: string) => [...same, ...near].filter(([, n]) => n === list).map(([x]) => x);
