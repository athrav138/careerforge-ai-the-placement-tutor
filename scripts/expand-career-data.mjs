#!/usr/bin/env node
// One-time generator: expands prisma/data/roles/roles.json and projects/projects.json
// using family templates + per-role extras. Writes explicit JSON (no runtime deps).
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "prisma", "data");
const rolesPath = join(DATA, "roles", "roles.json");
const projectsPath = join(DATA, "projects", "projects.json");
const roles = JSON.parse(readFileSync(rolesPath, "utf8"));
const projects = JSON.parse(readFileSync(projectsPath, "utf8"));
const roleKeys = new Set(roles.map((r) => r.key));
const projKeys = new Set(projects.map((p) => p.key));

// [skill, importance(1-5), proficiency(1-5), mandatory]
const FAM = {
  SWE: [["python",3,3,0],["javascript",4,3,0],["typescript",3,3,0],["sql",3,3,0],["git",3,3,1],["data-structures",3,3,0],["algorithms",3,3,0],["oop",3,3,0],["sdlc",3,2,0],["problem-solving",3,3,0],["communication",3,3,0]],
  FRONTEND: [["html",5,4,1],["css",5,4,1],["javascript",5,4,1],["typescript",4,3,0],["react",4,3,0],["responsive-design",4,3,1],["accessibility",3,2,0],["state-management",3,2,0],["git",3,3,1],["rest-api",3,2,0],["communication",3,3,0]],
  BACKEND: [["python",4,3,0],["javascript",4,3,0],["nodejs",4,3,0],["rest-api",5,3,1],["postgresql",4,3,1],["database-design",4,3,1],["authentication",4,2,1],["api-security",3,2,0],["git",3,3,1],["testing-methodologies",3,2,0],["communication",3,3,0]],
  MOBILE: [["dart",4,3,0],["flutter",4,3,0],["kotlin",3,3,0],["swift",3,3,0],["android",3,3,0],["ios",3,3,0],["rest-api",3,2,0],["git",3,3,1],["testing-methodologies",3,2,0],["communication",3,3,0]],
  DATA_ANALYTICS: [["excel",5,4,1],["sql",5,3,1],["python",4,3,0],["pandas",4,3,0],["data-cleaning",4,3,1],["eda",4,3,1],["data-visualization",4,3,1],["statistics",4,3,1],["business-intelligence",3,2,0],["communication",4,3,1]],
  DATA_SCIENCE: [["python",5,4,1],["statistics",5,4,1],["pandas",4,4,1],["numpy",4,3,1],["scikit-learn",5,3,1],["ml-fundamentals",5,3,1],["feature-engineering",4,3,1],["model-evaluation",4,3,1],["sql",3,2,0],["data-visualization",3,3,0]],
  DATA_ENGINEERING: [["python",4,3,1],["sql",5,4,1],["etl",5,3,1],["data-pipelines",5,3,1],["postgresql",4,3,1],["data-warehousing",4,3,1],["spark",3,2,0],["airflow",3,2,0],["kafka",3,2,0],["docker",3,2,0],["git",3,3,1]],
  AI_ML: [["python",5,4,1],["llm",4,3,0],["prompt-engineering",4,3,1],["rag",4,3,0],["vector-databases",4,3,0],["openai-api",4,3,0],["fastapi",4,3,0],["rest-api",4,3,0],["ml-fundamentals",4,3,0],["docker",3,2,0],["communication",3,3,0]],
  ML_ENG: [["python",5,4,1],["ml-fundamentals",5,4,1],["pytorch",4,3,1],["model-deployment",5,3,1],["mlops",5,3,1],["feature-engineering",4,3,1],["docker",4,3,1],["kubernetes",3,2,0],["data-pipelines",4,3,1],["sql",3,3,0],["communication",3,3,0]],
  CYBER: [["linux",5,4,1],["networking-fundamentals",5,4,1],["infosec",5,3,1],["network-security",4,3,1],["siem",4,2,1],["incident-response",4,2,1],["owasp",4,3,0],["tcp-ip",4,3,1],["documentation",3,3,0],["python",3,2,0]],
  PENTEST: [["linux",5,4,1],["penetration-testing",5,3,1],["ethical-hacking",5,3,1],["networking-fundamentals",4,4,1],["web-app-security",5,3,1],["owasp",4,3,1],["python",3,3,0],["cryptography",3,2,0],["risk-assessment",3,2,0],["documentation",4,3,1]],
  DEVOPS: [["linux",5,4,1],["git",4,4,1],["cicd",5,3,1],["docker",5,3,1],["kubernetes",4,3,1],["aws",4,3,1],["terraform",4,3,1],["github-actions",3,2,0],["monitoring",3,2,0],["bash",3,3,1],["deployment",4,3,1]],
  QA: [["manual-testing",5,4,1],["test-case-design",5,3,1],["automation-testing",4,3,1],["selenium",4,2,0],["api-testing",4,2,1],["debugging",4,3,1],["qa-methodologies",4,2,1],["documentation",3,3,0],["communication",3,3,0]],
  NETWORK: [["networking-fundamentals",5,4,1],["tcp-ip",5,4,1],["routing",4,3,1],["switching",4,3,1],["subnetting",4,3,1],["firewalls",3,2,1],["vpn",3,2,0],["linux-admin",3,3,1],["network-monitoring",3,2,0],["documentation",3,3,0]],
  DBA: [["postgresql",5,4,1],["mysql",3,3,0],["sql",5,4,1],["database-admin",5,3,1],["query-optimization",4,3,1],["indexing",4,3,1],["backup-recovery",4,3,1],["database-design",4,3,1],["linux-admin",3,3,0],["monitoring",3,2,0]],
  EMBEDDED: [["c",5,4,1],["cpp",4,3,1],["embedded-systems",5,3,1],["microcontrollers",4,3,1],["rtos",3,2,0],["iot",3,2,0],["sensor-integration",3,2,0],["debugging",4,3,1],["data-structures",3,3,1]],
};

// New roles: [key, title, family, entryLevel, experienceLevel, extraSkills[[k,i,p,m]], altTitles?]
const NEW_ROLES = [
  ["software-engineer","Software Engineer","SWE",1,"entry",[["system-design",3,2,0],["unit-testing",3,2,0]],["Software Developer","SWE"]],
  ["application-developer","Application Developer","SWE",1,"entry",[["java",3,3,0],["spring-boot",3,2,0]],["App Developer"]],
  ["software-architect","Software Architect","SWE",0,"senior",[["system-design",5,4,1],["software-architecture",5,4,1],["microservices",4,3,1],["distributed-systems",4,3,1],["technical-leadership",4,3,1]]],
  ["android-developer","Android Developer","MOBILE",1,"entry",[["kotlin",5,4,1],["android",5,4,1],["jetpack-compose",3,2,0],["rest-api",3,2,0]],["Android Engineer"]],
  ["ios-developer","iOS Developer","MOBILE",1,"entry",[["swift",5,4,1],["ios",5,4,1],["xcode",3,2,0],["rest-api",3,2,0]],["iOS Engineer"]],
  ["flutter-developer","Flutter Developer","MOBILE",1,"entry",[["dart",5,4,1],["flutter",5,4,1],["firebase",3,2,0],["rest-api",3,2,0]],["Flutter Engineer"]],
  ["react-native-developer","React Native Developer","MOBILE",1,"entry",[["javascript",5,4,1],["react-native",5,4,1],["typescript",4,3,0],["rest-api",3,2,0]],["RN Developer"]],
  ["bi-developer","BI Developer","DATA_ANALYTICS",0,"mid",[["powerbi",5,3,1],["tableau",4,3,0],["sql",5,4,1],["dashboard-development",5,3,1],["data-visualization",5,4,1]],["Business Intelligence Developer"]],
  ["product-analyst","Product Analyst","DATA_ANALYTICS",1,"entry",[["sql",5,3,1],["excel",4,3,1],["python",3,3,0],["a-b-testing",4,2,1],["data-visualization",4,3,1],["communication",4,3,1]],["Product Data Analyst"]],
  ["statistical-analyst","Statistical Analyst","DATA_SCIENCE",1,"entry",[["statistics",5,4,1],["r",4,3,0],["python",4,3,0],["hypothesis-testing",4,3,1],["regression",4,3,1],["excel",4,3,1]],["Statistician"]],
  ["applied-data-scientist","Applied Data Scientist","DATA_SCIENCE",0,"mid",[["python",5,4,1],["scikit-learn",5,3,1],["ml-fundamentals",4,3,1],["sql",4,3,1],["model-evaluation",4,3,1],["communication",4,3,1]]],
  ["etl-developer","ETL Developer","DATA_ENGINEERING",1,"entry",[["python",5,4,1],["sql",5,4,1],["etl",5,3,1],["data-pipelines",5,3,1],["airflow",4,2,1],["postgresql",4,3,1]],["ETL Engineer"]],
  ["analytics-engineer","Analytics Engineer","DATA_ENGINEERING",0,"mid",[["sql",5,4,1],["dbt",5,3,1],["python",4,3,1],["data-warehousing",4,3,1],["data-pipelines",4,3,1],["spark",3,2,0]],["Analytics Engineer"]],
  ["big-data-engineer","Big Data Engineer","DATA_ENGINEERING",0,"senior",[["spark",5,3,1],["kafka",4,3,1],["hadoop",3,2,0],["scala",3,2,0],["distributed-computing",4,3,1],["python",4,3,1],["sql",4,3,1]],["Big Data Developer"]],
  ["applied-ai-engineer","Applied AI Engineer","AI_ML",0,"mid",[["python",5,4,1],["llm",5,3,1],["openai-api",4,3,1],["rag",4,3,1],["fastapi",4,3,1],["prompt-engineering",4,3,1],["vector-databases",4,3,1]],["Applied AI Developer"]],
  ["generative-ai-engineer","Generative AI Engineer","AI_ML",0,"mid",[["python",5,4,1],["llm",5,4,1],["generative-ai",5,3,1],["prompt-engineering",5,4,1],["rag",5,3,1],["vector-databases",4,3,1],["pytorch",3,3,0],["huggingface",3,2,0]],["GenAI Engineer"]],
  ["ai-application-developer","AI Application Developer","AI_ML",1,"entry",[["python",5,4,1],["llm",4,3,1],["openai-api",4,3,1],["fastapi",4,3,1],["react",3,3,0],["rest-api",4,3,1],["prompt-engineering",4,3,1]],["AI App Developer"]],
  ["mlops-engineer","MLOps Engineer","ML_ENG",0,"senior",[["mlops",5,4,1],["model-deployment",5,4,1],["docker",5,4,1],["kubernetes",4,3,1],["python",5,4,1],["cicd",4,3,1],["monitoring",4,3,1],["ml-fundamentals",4,3,1],["terraform",3,2,0]],["MLOps"]],
  ["nlp-engineer","NLP Engineer","AI_ML",0,"mid",[["python",5,4,1],["nlp",5,4,1],["pytorch",4,3,1],["transformers",4,3,1],["huggingface",4,3,1],["nlp-libraries",4,3,1],["ml-fundamentals",4,3,1],["model-evaluation",4,3,1]],["Natural Language Processing Engineer"]],
  ["computer-vision-engineer","Computer Vision Engineer","AI_ML",0,"mid",[["python",5,4,1],["computer-vision",5,4,1],["pytorch",4,3,1],["opencv",4,3,1],["deep-learning",4,3,1],["image-processing",4,3,1],["model-evaluation",4,3,1]],["CV Engineer"]],
  ["deep-learning-engineer","Deep Learning Engineer","AI_ML",0,"senior",[["python",5,4,1],["deep-learning",5,4,1],["pytorch",5,4,1],["tensorflow",4,3,0],["neural-networks",5,3,1],["model-deployment",4,3,1],["mlops",3,2,0],["model-evaluation",4,3,1]],["DL Engineer"]],
  ["cybersecurity-analyst","Cybersecurity Analyst","CYBER",1,"entry",[["network-security",5,3,1],["linux",4,3,1],["tcp-ip",4,3,1],["security-monitoring",4,2,1],["incident-response",4,2,1],["documentation",3,3,0],["communication",3,3,0]],["InfoSec Analyst","Security Analyst"]],
  ["information-security-analyst","Information Security Analyst","CYBER",0,"mid",[["infosec",5,4,1],["iam",4,3,1],["cryptography",4,3,1],["compliance",4,2,1],["risk-assessment",4,2,1],["linux",4,3,1],["network-security",4,3,1],["documentation",4,3,1]],["InfoSec Analyst"]],
  ["vulnerability-assessment-analyst","Vulnerability Assessment Analyst","CYBER",0,"mid",[["vulnerability-assessment",5,3,1],["vulnerability-management",4,3,1],["network-security",4,3,1],["linux",4,3,1],["python",3,3,0],["nmap",3,2,0],["documentation",4,3,1]],["Vuln Analyst"]],
  ["application-security-engineer","Application Security Engineer","CYBER",0,"senior",[["appsec",5,4,1],["secure-coding",5,4,1],["owasp",5,4,1],["web-app-security",5,4,1],["api-security",4,3,1],["python",3,3,0],["threat-modeling",4,3,1],["devsecops",3,2,0]],["AppSec Engineer"]],
  ["cloud-architect","Cloud Architect","DEVOPS",0,"senior",[["aws",5,4,1],["azure",4,3,0],["gcp",4,3,0],["cloud-computing",5,4,1],["iac",5,4,1],["terraform",4,3,1],["kubernetes",4,3,1],["high-availability",4,3,1],["disaster-recovery",4,3,1],["networking-fundamentals",4,3,1]],["Cloud Solutions Architect"]],
  ["cloud-developer","Cloud Developer","DEVOPS",1,"entry",[["aws",4,3,1],["python",4,3,1],["serverless",4,2,1],["docker",4,3,1],["cicd",4,3,1],["rest-api",4,3,1],["iam",3,2,0],["git",3,3,1]],["Cloud Engineer (Developer)"]],
  ["platform-engineer","Platform Engineer","DEVOPS",0,"senior",[["kubernetes",5,4,1],["docker",5,4,1],["terraform",5,4,1],["cicd",5,4,1],["linux",5,4,1],["monitoring",4,3,1],["gitops",3,2,0],["python",3,3,0],["iam",3,2,0]],["Internal Developer Platform Engineer"]],
  ["infrastructure-engineer","Infrastructure Engineer","DEVOPS",0,"mid",[["linux",5,4,1],["networking-fundamentals",4,3,1],["virtualization",4,3,1],["terraform",4,3,1],["aws",4,3,1],["storage-systems",3,2,0],["backup-recovery",4,3,1],["high-availability",4,3,1],["monitoring",4,3,1]],["Infra Engineer"]],
  ["network-administrator","Network Administrator","NETWORK",0,"mid",[["networking-fundamentals",5,4,1],["tcp-ip",5,4,1],["routing",5,3,1],["switching",5,3,1],["subnetting",4,3,1],["firewalls",4,3,1],["vpn",4,3,1],["network-monitoring",4,3,1],["linux-admin",4,3,1],["documentation",4,3,1]],["NetAdmin"]],
  ["network-security-engineer","Network Security Engineer","CYBER",0,"senior",[["network-security",5,4,1],["firewalls",5,3,1],["ids-ips",4,3,1],["tcp-ip",5,4,1],["network-monitoring",4,3,1],["siem",4,3,1],["cryptography",3,2,0],["linux",4,3,1],["incident-response",4,3,1]],["Network Sec Engineer"]],
  ["linux-system-administrator","Linux System Administrator","NETWORK",1,"entry",[["linux-admin",5,4,1],["linux",5,4,1],["bash",4,3,1],["sysadmin",5,3,1],["networking-fundamentals",3,2,0],["backup-recovery",3,2,0],["monitoring",3,2,0],["documentation",3,3,0]],["Linux SysAdmin","SysAdmin"]],
  ["database-developer","Database Developer","DBA",1,"entry",[["sql",5,4,1],["postgresql",4,3,1],["database-design",4,3,1],["orm",3,2,0],["python",3,3,0],["mysql",3,2,0],["transactions",4,3,1],["indexing",3,2,0]],["DB Developer"]],
  ["database-engineer","Database Engineer","DBA",0,"senior",[["postgresql",5,4,1],["sql",5,4,1],["database-design",5,4,1],["query-optimization",5,3,1],["indexing",5,3,1],["database-admin",4,3,1],["distributed-systems",3,2,0],["transactions",4,3,1],["nosql",3,2,0]],["DB Engineer"]],
  ["software-test-engineer","Software Test Engineer","QA",1,"entry",[["manual-testing",5,4,1],["test-case-design",5,3,1],["automation-testing",4,3,1],["api-testing",4,2,1],["debugging",4,3,1],["qa-methodologies",4,2,1],["documentation",3,3,0],["communication",3,3,0]],["Test Engineer","QA Engineer"]],
  ["automation-test-engineer","Automation Test Engineer","QA",0,"mid",[["automation-testing",5,4,1],["test-automation",5,3,1],["selenium",4,3,1],["playwright",4,3,1],["python",4,3,1],["javascript",3,3,0],["cicd-testing",4,3,1],["api-testing",4,3,1],["debugging",4,3,1]],["SDET","Test Automation Engineer"]],
  ["performance-test-engineer","Performance Test Engineer","QA",0,"senior",[["performance-testing",5,4,1],["api-testing",4,3,1],["python",4,3,1],["jmeter",3,2,0],["load-testing",3,2,0],["debugging",4,3,1],["linux",3,3,0],["documentation",3,3,0]],["Performance Engineer"]],
  ["embedded-systems-engineer","Embedded Systems Engineer","EMBEDDED",0,"mid",[["c",5,4,1],["cpp",5,3,1],["embedded-systems",5,4,1],["microcontrollers",5,3,1],["rtos",4,3,1],["sensor-integration",4,3,1],["debugging",4,3,1],["data-structures",4,3,1],["operating-systems",3,2,0]],["Embedded Engineer","Firmware Engineer"]],
  ["iot-developer","IoT Developer","EMBEDDED",1,"entry",[["iot",5,3,1],["embedded-systems",4,3,1],["c",4,3,1],["sensor-integration",5,3,1],["mqtt",4,2,1],["python",3,3,0],["cloud-computing",3,2,0],["rest-api",3,2,0],["debugging",3,2,0]],["IoT Engineer"]],
  ["blockchain-developer","Blockchain Developer","EMERGING",0,"mid",[["blockchain",5,3,1],["smart-contracts",5,3,1],["solidity",4,3,1],["javascript",4,3,0],["python",3,3,0],["rest-api",3,2,0],["cryptography",4,3,1],["database-design",3,2,0],["git",3,3,1]],["Web3 Developer"]],
  ["ar-vr-developer","AR/VR Developer","EMERGING",0,"mid",[["ar-vr",5,3,1],["unity",5,3,1],["csharp",4,3,1],["3d-modeling",3,2,0],["unity-development",4,3,1],["game-development",3,2,0],["javascript",3,2,0],["git",3,3,1]],["XR Developer"]],
];

const FAM_DESC = {
  SWE:"Designs, builds and maintains software systems and applications.",
  FRONTEND:"Builds user-facing web interfaces with modern JavaScript frameworks.",
  BACKEND:"Builds server-side services, APIs, and business logic.",
  MOBILE:"Builds native or cross-platform mobile applications.",
  DATA_ANALYTICS:"Analyzes data to extract insights and support business decisions.",
  DATA_SCIENCE:"Builds statistical models and ML solutions from data.",
  DATA_ENGINEERING:"Builds pipelines and infrastructure for data processing.",
  AI_ML:"Builds AI-powered applications and machine learning systems.",
  ML_ENG:"Designs, deploys and operates production machine learning systems.",
  CYBER:"Protects systems and data through security analysis, monitoring and testing.",
  PENTEST:"Performs authorized security testing to find vulnerabilities.",
  DEVOPS:"Automates and manages infrastructure and deployment pipelines.",
  QA:"Ensures software quality through testing and validation.",
  NETWORK:"Designs, configures and maintains network infrastructure.",
  DBA:"Administers and maintains database systems.",
  EMBEDDED:"Develops software for embedded systems and IoT devices.",
  EMERGING:"Develops applications for emerging technology domains.",
};

const RESPONSIBILITIES = {
  SWE:["Design and implement software features","Write clean, tested code","Collaborate in agile teams","Debug and resolve issues"],
  FRONTEND:["Implement responsive UI components","Optimize performance and accessibility","Integrate frontend with backend APIs"],
  BACKEND:["Design and implement REST/GraphQL APIs","Model data and optimize queries","Ensure security and reliability of services"],
  MOBILE:["Develop mobile app features","Integrate device APIs","Publish to app stores"],
  DATA_ANALYTICS:["Clean and transform datasets","Build reports and dashboards","Communicate findings to stakeholders"],
  DATA_SCIENCE:["Develop predictive models","Perform statistical analysis","Deploy ML solutions"],
  DATA_ENGINEERING:["Design data pipelines","Manage data warehouses","Ensure data quality and reliability"],
  AI_ML:["Build AI-powered features","Integrate LLM and ML models","Develop RAG and agent systems"],
  ML_ENG:["Build ML pipelines","Deploy and monitor models","Optimize inference performance"],
  CYBER:["Monitor security events","Investigate incidents","Recommend security improvements"],
  PENTEST:["Plan and execute penetration tests","Exploit vulnerabilities safely","Report findings and remediation"],
  DEVOPS:["Build CI/CD pipelines","Manage cloud infrastructure","Automate deployments"],
  QA:["Design and execute tests","Automate test suites","Report defects"],
  NETWORK:["Design network architectures","Configure routers and switches","Troubleshoot network issues"],
  DBA:["Manage databases","Optimize performance","Ensure data integrity"],
  EMBEDDED:["Develop firmware","Interface with hardware","Optimize for constrained resources"],
  EMERGING:["Prototype emerging-tech applications","Research new platforms","Deliver proof-of-concept projects"],
};

let added = 0;
for (const [key,title,fam,entry,lvl,extra,alts] of NEW_ROLES) {
  if (roleKeys.has(key)) continue;
  const tmpl = FAM[fam] || FAM.SWE;
  const seen = new Set(tmpl.map((t) => t[0]));
  const skills = tmpl.concat(extra.filter((e) => !seen.has(e[0]))).map(([skill,importance,proficiency,mandatory]) => ({
    skill, importance, proficiency, mandatory: !!mandatory,
    reason: `Core requirement for ${title}`,
  }));
  roles.push({
    key, title, family: fam === "ML_ENG" ? "AI_ML" : fam === "PENTEST" ? "CYBERSECURITY" : fam === "EMERGING" ? "EMERGING_TECHNOLOGIES" : fam === "DBA" ? "DATABASES" : fam === "NETWORK" ? "NETWORKING" : ({SWE:"SOFTWARE_ENGINEERING",FRONTEND:"SOFTWARE_ENGINEERING",BACKEND:"SOFTWARE_ENGINEERING",MOBILE:"SOFTWARE_ENGINEERING",DATA_ANALYTICS:"DATA_ANALYTICS",DATA_SCIENCE:"DATA_SCIENCE",DATA_ENGINEERING:"DATA_ENGINEERING",AI_ML:"AI_ML",CYBER:"CYBERSECURITY",DEVOPS:"CLOUD_DEVOPS",QA:"TESTING_QA",EMBEDDED:"EMERGING_TECHNOLOGIES"}[fam]||fam),
    altTitles: alts || [],
    description: FAM_DESC[fam] || "Technology role.",
    responsibilities: RESPONSIBILITIES[fam] || RESPONSIBILITIES.SWE,
    entryLevel: !!entry,
    experienceLevel: lvl,
    skills,
  });
  roleKeys.add(key);
  added++;
}
writeFileSync(rolesPath, JSON.stringify(roles, null, 1));
console.log("roles added:", added, "total:", roles.length);

// ---------- Projects ----------
// [key,title,category,difficulty,hours,[[roleKey,isPrimary]...], [skills...], [outcomes...], [prereqs...], portfolioValue]
const NEW_PROJECTS = [
  ["student-performance-analysis","Student Performance Analysis","ANALYTICS","BEGINNER",20,[["data-analyst",1],["product-analyst",0]],["sql","excel","python","data-visualization","statistics"],["Cleaned dataset","Performance metrics dashboard","Insights report"],["excel","sql"],3],
  ["ecommerce-sales-analysis","E-commerce Sales Analysis","ANALYTICS","BEGINNER",25,[["data-analyst",1],["bi-developer",0]],["sql","excel","pandas","data-visualization","business-intelligence"],["Sales trend analysis","Category breakdown","SQL query set"],["excel","sql"],3],
  ["hr-analytics-dashboard","HR Analytics Dashboard","ANALYTICS","INTERMEDIATE",35,[["bi-developer",1],["data-analyst",0]],["sql","powerbi","data-visualization","statistics","python"],["Attrition overview","Department metrics","Interactive dashboard"],["sql","powerbi"],4],
  ["marketing-campaign-analysis","Marketing Campaign Analysis","ANALYTICS","INTERMEDIATE",30,[["data-analyst",1],["product-analyst",0]],["sql","excel","statistics","data-visualization","a-b-testing"],["Campaign ROI analysis","A/B test report","Visualization deck"],["sql","excel"],3],
  ["inventory-analysis","Inventory Analysis","ANALYTICS","BEGINNER",20,[["data-analyst",1]],["excel","sql","data-cleaning","data-visualization"],["Stock turnover metrics","Reorder recommendations","Cleaned inventory dataset"],["excel","sql"],3],
  ["business-kpi-dashboard","Business KPI Dashboard","ANALYTICS","INTERMEDIATE",30,[["bi-developer",1],["data-visualization-specialist",0]],["sql","powerbi","dashboard-development","data-visualization","kpi-definition"],["KPI definitions","Live dashboard","Executive summary"],["sql","powerbi"],4],
  ["house-price-prediction","House Price Prediction","DATA_SCIENCE","INTERMEDIATE",35,[["data-scientist",1]],["python","pandas","scikit-learn","regression","model-evaluation"],["Trained regression model","RMSE metrics","Feature analysis"],["python","scikit-learn"],5],
  ["loan-approval-prediction","Loan Approval Prediction","DATA_SCIENCE","INTERMEDIATE",35,[["data-scientist",1]],["python","pandas","scikit-learn","classification","model-evaluation"],["Classification model","Precision/recall report","Risk insights"],["python","scikit-learn"],5],
  ["employee-attrition-prediction","Employee Attrition Prediction","DATA_SCIENCE","INTERMEDIATE",35,[["data-scientist",1],["hr-analytics",0]],["python","pandas","scikit-learn","classification","statistics"],["Attrition classifier","Feature importance","Business recommendations"],["python","ml-fundamentals"],4],
  ["customer-segmentation","Customer Segmentation","DATA_SCIENCE","INTERMEDIATE",30,[["data-scientist",1]],["python","pandas","scikit-learn","clustering","data-visualization"],["Segment clusters","Customer personas","Visualization report"],["python","clustering"],4],
  ["credit-risk-analysis","Credit Risk Analysis","DATA_SCIENCE","ADVANCED",45,[["data-scientist",1]],["python","pandas","scikit-learn","classification","model-evaluation","statistics"],["Risk model","ROC analysis","Mitigation strategies"],["python","ml-fundamentals","statistics"],5],
  ["student-performance-prediction","Student Performance Prediction","DATA_SCIENCE","INTERMEDIATE",30,[["data-scientist",1],["data-analyst",0]],["python","pandas","scikit-learn","regression","statistics"],["Prediction model","Accuracy report","Feature insights"],["python","statistics"],4],
  ["loan-default-prediction","Loan Default Prediction","DATA_SCIENCE","ADVANCED",45,[["data-scientist",1]],["python","pandas","scikit-learn","classification","model-evaluation"],["Default classifier","Calibration analysis","Risk scoring"],["python","ml-fundamentals"],5],
  ["spam-detection","Spam Detection","AI_ML","BEGINNER",25,[["data-scientist",1],["ai-engineer",0]],["python","scikit-learn","nlp","text-processing","classification"],["Spam classifier","Precision/recall","Dataset pipeline"],["python","nlp"],4],
  ["time-series-forecasting","Time Series Forecasting","DATA_SCIENCE","INTERMEDIATE",35,[["data-scientist",1]],["python","pandas","time-series","scikit-learn","matplotlib"],["Forecast model","Backtesting results","Visualization"],["python","time-series"],4],
  ["anomaly-detection-system","Anomaly Detection System","AI_ML","INTERMEDIATE",35,[["data-scientist",1]],["python","pandas","scikit-learn","anomaly-detection","numpy"],["Anomaly detector","Threshold tuning","Alert examples"],["python","ml-fundamentals"],4],
  ["model-deployment-api","Model Deployment API","AI_ML","ADVANCED",50,[["machine-learning-engineer",1],["mlops-engineer",0]],["python","fastapi","scikit-learn","docker","model-deployment"],["REST inference API","Docker image","Load test results"],["python","fastapi","docker"],5],
  ["api-based-data-ingestion","API-Based Data Ingestion System","DATA_ENGINEERING","INTERMEDIATE",35,[["data-engineer",1],["etl-developer",0]],["python","requests","pandas","etl","airflow"],["Scheduled ingestion","Raw data store","Error handling"],["python","etl"],4],
  ["real-time-data-processing","Real-Time Data Processing Pipeline","DATA_ENGINEERING","ADVANCED",50,[["data-engineer",1],["big-data-engineer",0]],["python","kafka","spark","stream-processing","pandas"],["Streaming ingestion","Real-time aggregation","Latency metrics"],["python","kafka"],5],
  ["batch-data-processing","Batch Data Processing System","DATA_ENGINEERING","INTERMEDIATE",35,[["data-engineer",1],["etl-developer",0]],["python","spark","etl","pandas","airflow"],["Batch jobs","Processed output","Orchestration DAG"],["python","etl"],4],
  ["streaming-analytics-pipeline","Streaming Analytics Pipeline","DATA_ENGINEERING","ADVANCED",50,[["data-engineer",1],["analytics-engineer",0]],["python","kafka","spark-streaming","stream-processing","dbt"],["Streaming analytics","Windowed aggregations","Monitoring"],["python","kafka","stream-processing"],5],
  ["data-quality-monitoring","Data Quality Monitoring System","DATA_ENGINEERING","INTERMEDIATE",35,[["data-engineer",1],["analytics-engineer",0]],["python","sql","great-expectations","airflow","data-quality"],["DQ checks","Alerting","Quality dashboard"],["python","sql"],4],
  ["cloud-data-pipeline","Cloud Data Pipeline","DATA_ENGINEERING","ADVANCED",50,[["data-engineer",1],["cloud-engineer",0]],["python","aws","s3","lambda","airflow","dbt"],["Cloud-native pipeline","Serverless transforms","Cost report"],["python","aws","etl"],5],
  ["automated-data-transformation","Automated Data Transformation","DATA_ENGINEERING","INTERMEDIATE",30,[["etl-developer",1],["data-engineer",0]],["python","dbt","sql","airflow","pandas"],["Transform models","Automated tests","Documentation"],["sql","dbt"],4],
  ["log-analytics-pipeline","Log Analytics Pipeline","DATA_ENGINEERING","ADVANCED",45,[["data-engineer",1],["security-analyst",0]],["python","elasticsearch","kibana","log-analysis","airflow"],["Log ingestion","Parsed fields","Search dashboards"],["python","log-analysis"],4],
  ["ai-resume-analyzer","AI Resume Analyzer","AI_ML","INTERMEDIATE",40,[["ai-engineer",1],["ai-application-developer",0]],["python","nlp","llm","openai-api","fastapi","pandas"],["Resume parser","Skill extraction","Match scoring"],["python","nlp","llm"],5],
  ["ai-career-recommendation","AI Career Recommendation Assistant","AI_ML","INTERMEDIATE",40,[["ai-engineer",1]],["python","llm","rag","vector-databases","fastapi"],["RAG recommender","Career matching","Explanation output"],["python","rag","llm"],5],
  ["ai-job-description-analyzer","AI Job Description Analyzer","AI_ML","INTERMEDIATE",35,[["ai-engineer",1],["ai-application-developer",0]],["python","nlp","llm","openai-api","pandas"],["JD parser","Skill extraction","Match report"],["python","nlp"],4],
  ["ai-skill-gap-analyzer","AI Skill Gap Analyzer","AI_ML","ADVANCED",50,[["ai-engineer",1]],["python","llm","rag","vector-databases","fastapi","pandas"],["Gap analysis engine","Roadmap suggestions","Confidence scores"],["python","rag","llm"],5],
  ["ai-document-qa","AI Document Question Answering","AI_ML","INTERMEDIATE",40,[["ai-engineer",1],["nlp-engineer",0]],["python","rag","vector-databases","llm","openai-api"],["Doc ingestion","QA interface","Citation support"],["python","rag","llm"],5],
  ["ai-interview-assistant","AI Interview Assistant","AI_ML","INTERMEDIATE",40,[["ai-engineer",1],["ai-application-developer",0]],["python","llm","prompt-engineering","speech-recognition","fastapi","react"],["Mock interview","Feedback scoring","Speech interface"],["python","llm"],5],
  ["ai-study-assistant","AI Study Assistant","AI_ML","BEGINNER",30,[["ai-engineer",1],["ai-application-developer",0]],["python","llm","openai-api","react","fastapi"],["Study chat","Flashcard generation","Quiz mode"],["python","llm"],4],
  ["model-monitoring-system","Model Monitoring System","AI_ML","ADVANCED",50,[["mlops-engineer",1],["machine-learning-engineer",0]],["python","mlflow","model-monitoring","data-drift","docker","prometheus"],["Drift dashboards","Alerting","Model registry"],["python","mlops","docker"],5],
  ["authentication-api","Authentication API","BACKEND","BEGINNER",25,[["backend-developer",1],["api-developer",0]],["nodejs","express","jwt","bcrypt","postgresql","rest-api"],["Register/login endpoints","JWT refresh","Password hashing"],["nodejs","sql"],4],
  ["job-application-api","Job Application REST API","BACKEND","INTERMEDIATE",35,[["api-developer",1],["backend-developer",0]],["nodejs","express","postgresql","rest-api","authentication","authorization"],["CRUD endpoints","Role-based access","Pagination"],["nodejs","sql"],4],
  ["inventory-management-api","Inventory Management API","BACKEND","INTERMEDIATE",35,[["backend-developer",1],["api-developer",0]],["python","django","postgresql","rest-api","authentication"],["Product CRUD","Stock tracking","Order endpoints"],["python","sql"],4],
  ["notification-service","Notification Service","BACKEND","INTERMEDIATE",30,[["backend-developer",1]],["nodejs","express","redis","websockets","postgresql"],["Email/SMS/push","Queue processing","WebSocket alerts"],["nodejs","redis"],4],
  ["file-management-api","File Management API","BACKEND","INTERMEDIATE",30,[["backend-developer",1],["api-developer",0]],["python","fastapi","aws-s3","postgresql","rest-api"],["Upload/download","Presigned URLs","Metadata DB"],["python","fastapi"],4],
  ["rbac-system","Role-Based Access Control System","BACKEND","INTERMEDIATE",35,[["backend-developer",1],["api-developer",0]],["nodejs","express","postgresql","authorization","authentication","jwt"],["RBAC middleware","Permission checks","Audit log"],["nodejs","sql"],4],
  ["api-rate-limiting","API Rate Limiting System","BACKEND","INTERMEDIATE",30,[["backend-developer",1],["api-developer",0]],["nodejs","express","redis","rate-limiting","rest-api"],["Rate limiter","Sliding window","429 responses"],["nodejs","redis"],4],
  ["payment-integration-sandbox","Payment Integration Sandbox","BACKEND","ADVANCED",40,[["backend-developer",1]],["nodejs","express","payment-gateways","postgresql","webhooks"],["Payment flow","Webhook handling","Sandbox testing"],["nodejs","sql"],4],
  ["job-portal","Job Portal Platform","FULLSTACK","INTERMEDIATE",60,[["fullstack-developer",1],["backend-developer",0],["frontend-developer",0]],["react","nodejs","express","postgresql","authentication","rest-api"],["Job postings","Applications","Employer dashboard"],["javascript","sql"],5],
  ["placement-management-portal","Student Placement Management Portal","FULLSTACK","ADVANCED",80,[["fullstack-developer",1],["backend-developer",0]],["react","nodejs","express","postgresql","authentication","rest-api","redis"],["Student profiles","Drive management","Placement reports"],["javascript","nodejs","sql"],5],
  ["learning-management-system","Learning Management System","FULLSTACK","INTERMEDIATE",60,[["fullstack-developer",1]],["react","nodejs","express","postgresql","rest-api","authentication"],["Course CRUD","Enrollments","Progress tracking"],["javascript","nodejs","sql"],4],
  ["online-examination-platform","Online Examination Platform","FULLSTACK","INTERMEDIATE",60,[["fullstack-developer",1],["qa-engineer",0]],["react","nodejs","express","postgresql","authentication","timer"],["Exam engine","Timer enforcement","Results & analytics"],["javascript","nodejs","sql"],4],
  ["resume-builder","Resume Builder App","FULLSTACK","BEGINNER",30,[["fullstack-developer",1],["frontend-developer",0]],["react","nodejs","express","postgresql","rest-api"],["Template editor","PDF export","Profile storage"],["javascript","sql"],3],
  ["college-admission-portal","College Admission Portal","FULLSTACK","INTERMEDIATE",55,[["fullstack-developer",1]],["react","nodejs","express","postgresql","authentication","rest-api"],["Application forms","Document upload","Status tracking"],["javascript","nodejs","sql"],4],
  ["ecommerce-application","E-Commerce Application","FULLSTACK","INTERMEDIATE",65,[["fullstack-developer",1],["backend-developer",0]],["react","nodejs","express","postgresql","payment-gateways","rest-api"],["Product catalog","Cart","Checkout flow"],["javascript","nodejs","sql"],5],
  ["task-management-system","Task Management System","FULLSTACK","BEGINNER",30,[["fullstack-developer",1],["frontend-developer",0]],["react","nodejs","express","postgresql","rest-api"],["Task CRUD","Kanban board","Team collaboration"],["javascript","sql"],3],
  ["career-guidance-platform","Career Guidance Platform","FULLSTACK","INTERMEDIATE",55,[["fullstack-developer",1],["ai-engineer",0]],["react","nodejs","express","postgresql","llm","rest-api"],["Career quiz","AI recommendations","Roadmap view"],["javascript","nodejs","sql"],5],
  ["project-collaboration-platform","Project Collaboration Platform","FULLSTACK","ADVANCED",70,[["fullstack-developer",1]],["react","nodejs","express","postgresql","websockets","redis"],["Real-time collaboration","Task boards","File sharing"],["javascript","nodejs","sql"],5],
  ["network-traffic-analysis","Network Traffic Analysis","CYBERSECURITY","ADVANCED",50,[["security-analyst",1],["network-engineer",0]],["wireshark","tcpdump","tcp-ip","networking-fundamentals","python","linux"],["Traffic captures","Protocol analysis","Anomaly detection"],["networking-fundamentals","linux"],5],
  ["security-log-analyzer","Security Log Analyzer","CYBERSECURITY","INTERMEDIATE",40,[["soc-analyst",1],["security-engineer",0]],["python","siem","log-analysis","linux","regex"],["Log parser","Correlation rules","Alert dashboard"],["python","linux"],4],
  ["vulnerability-assessment-lab","Vulnerability Assessment Lab","CYBERSECURITY","INTERMEDIATE",40,[["penetration-tester",1],["security-engineer",0]],["nmap","linux","vulnerability-assessment","python","documentation"],["Scan reports","Risk ratings","Remediation plan"],["linux","vulnerability-assessment"],4],
  ["password-security-analyzer","Password Security Analyzer","CYBERSECURITY","BEGINNER",25,[["security-engineer",1],["penetration-tester",0]],["python","hashing","cryptography","linux"],["Hash analysis","Strength checker","Report"],["python","cryptography"],3],
  ["web-security-testing-lab","Web Security Testing Lab","CYBERSECURITY","INTERMEDIATE",40,[["penetration-tester",1]],["owasp","burp-suite","python","linux","web-app-security"],["Vuln findings","Proof-of-concept","Remediation guide"],["linux","owasp"],4],
  ["intrusion-detection-prototype","Intrusion Detection Prototype","CYBERSECURITY","ADVANCED",50,[["soc-analyst",1],["security-engineer",0]],["python","siem","machine-learning","network-security","linux"],["IDS prototype","Detection rules","False-positive analysis"],["python","linux","network-security"],5],
  ["file-integrity-monitoring","File Integrity Monitoring System","CYBERSECURITY","INTERMEDIATE",35,[["security-engineer",1]],["python","linux","hashing","audit-logging"],["FIM agent","Change alerts","Baseline reports"],["python","linux"],4],
  ["phishing-url-classification","Phishing URL Classification","CYBERSECURITY","INTERMEDIATE",35,[["security-analyst",1],["data-scientist",0]],["python","scikit-learn","nlp","url-features","pandas"],["URL classifier","Feature extraction","Evaluation metrics"],["python","ml-fundamentals"],4],
  ["containerized-web-app","Containerized Web Application","DEVOPS","BEGINNER",25,[["devops-engineer",1],["cloud-developer",0]],["docker","docker-compose","nginx","linux","cicd"],["Dockerfiles","Compose stack","CI build"],["docker","linux"],4],
  ["automated-cicd-pipeline","Automated CI/CD Pipeline","DEVOPS","INTERMEDIATE",30,[["devops-engineer",1]],["github-actions","cicd","docker","git","bash"],["Pipeline config","Auto tests","Auto deploy"],["git","docker"],4],
  ["cloud-based-deployment","Cloud-Based Application Deployment","DEVOPS","INTERMEDIATE",35,[["cloud-engineer",1],["cloud-developer",0]],["aws","docker","cicd","monitoring","terraform"],["Deployed app","CI/CD","Monitoring dashboards"],["aws","docker"],4],
  ["container-monitoring-system","Container Monitoring System","DEVOPS","INTERMEDIATE",35,[["devops-engineer",1],["sre",0]],["prometheus","grafana","docker","kubernetes","monitoring"],["Metrics pipeline","Dashboards","Alert rules"],["docker","monitoring"],4],
  ["infrastructure-automation-lab","Infrastructure Automation Lab","DEVOPS","INTERMEDIATE",35,[["cloud-engineer",1],["devops-engineer",0]],["terraform","aws","ansible","linux","bash"],["IaC modules","Provisioned infra","Runbooks"],["terraform","linux"],4],
  ["microservices-deployment","Microservices Deployment","DEVOPS","ADVANCED",60,[["devops-engineer",1],["backend-developer",0]],["kubernetes","docker","helm","istio","monitoring","aws"],["K8s deployment","Service mesh","Observability"],["kubernetes","docker"],5],
  ["backup-recovery-automation","Backup and Recovery Automation","DEVOPS","INTERMEDIATE",30,[["devops-engineer",1],["sre",0]],["bash","aws","linux","backup-recovery","cron"],["Backup scripts","Restore test","Alerting"],["linux","bash"],4],
  ["student-career-tracker","Student Career Tracker App","MOBILE","BEGINNER",30,[["mobile-developer",1],["flutter-developer",0]],["flutter","dart","firebase","rest-api"],["Cross-platform app","Profile tracking","Placement timeline"],["flutter","dart"],3],
  ["attendance-management-app","Attendance Management App","MOBILE","INTERMEDIATE",35,[["android-developer",1],["mobile-developer",0]],["kotlin","android","firebase","rest-api"],["QR attendance","Reports","Admin panel"],["kotlin","android"],4],
  ["personal-finance-tracker","Personal Finance Tracker","MOBILE","BEGINNER",25,[["flutter-developer",1],["mobile-developer",0]],["flutter","dart","sqflite","charts"],["Expense tracking","Budgets","Reports"],["flutter","dart"],3],
  ["mobile-job-search-app","Mobile Job Search App","MOBILE","INTERMEDIATE",40,[["react-native-developer",1],["mobile-developer",0]],["react-native","javascript","rest-api","typescript","firebase"],["Job search","Saved listings","Application tracking"],["javascript","react-native"],4],
  ["iot-smart-monitoring","IoT Smart Monitoring System","EMBEDDED","ADVANCED",60,[["iot-developer",1],["embedded-developer",0]],["iot","embedded-systems","mqtt","sensor-integration","python","c"],["Sensor nodes","MQTT broker","Dashboard"],["embedded-systems","mqtt"],5],
  ["smart-agriculture-monitoring","Smart Agriculture Monitoring Prototype","EMBEDDED","ADVANCED",60,[["iot-developer",1]],["iot","embedded-systems","sensor-integration","mqtt","python","solar"],["Field sensors","Irrigation control","Data dashboard"],["embedded-systems","sensor-integration"],5],
  ["robotics-simulation","Robotics Simulation Project","EMERGING",0,"senior",[["embedded-developer",1],["ai-researcher",0]],["python","robotics","simulation","computer-vision","matplotlib"],["Simulated robot","Path planning","Performance metrics"],["python","simulation"],5],
  ["flutter-learning-app","Flutter Learning Application","MOBILE","INTERMEDIATE",35,[["flutter-developer",1]],["flutter","dart","firebase","riverpod"],["Course player","Progress tracking","Offline mode"],["flutter","dart"],4],
];

const CAT_DOMAIN = {FRONTEND:"Software Engineering",BACKEND:"Software Engineering",FULLSTACK:"Software Engineering",MOBILE:"Software Engineering",ANALYTICS:"Data Analytics",DATA_SCIENCE:"Data Science",AI_ML:"Artificial Intelligence & Machine Learning",DATA_ENGINEERING:"Data Engineering",DEVOPS:"Cloud & DevOps",CLOUD:"Cloud & DevOps",CYBERSECURITY:"Cybersecurity",NETWORKING:"Networking & Systems",TESTING:"Testing & Quality Assurance",EMBEDDED:"Emerging Technologies",EMERGING:"Emerging Technologies",SYSTEM_DESIGN:"Software Engineering"};
const VER = "CURATED_CONCEPT";

let pAdded = 0;
for (const [key,title,cat,diff,hours,roleList,skills,outcomes,prereqs,pv] of NEW_PROJECTS) {
  if (projKeys.has(key)) continue;
  const primary = roleList.find((r) => r[1])?.[0] || roleList[0]?.[0];
  const primaryRole = roles.find((r) => r.key === primary);
  projects.push({
    key, title,
    description: `${title} — curated portfolio project for ${cat.toLowerCase().replace(/_/g," ")} skill development.`,
    category: cat, difficulty: diff, estimatedHours: hours,
    roles: roleList.map(([k,isPrimary]) => ({key:k,isPrimary:!!isPrimary})),
    skills, outcomes, prerequisites: prereqs,
    portfolioValue: pv,
    verificationStatus: VER,
    source: "Curated",
  });
  projKeys.add(key);
  pAdded++;
}
writeFileSync(projectsPath, JSON.stringify(projects, null, 1));
console.log("projects added:", pAdded, "total:", projects.length);
