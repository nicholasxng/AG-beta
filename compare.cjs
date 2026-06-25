const fs = require('fs');

const text = fs.readFileSync('/Users/nicholasng/.gemini/antigravity/brain/9234ba49-5f85-4978-912c-4044a5ddca1c/.system_generated/steps/2343/output.txt', 'utf8');
const jsonStr = text.substring(text.indexOf('{'));
const jiraData = JSON.parse(jsonStr);

const jiraStatuses = {};
for (const item of jiraData.issues) {
    jiraStatuses[item.key] = item.fields.status.name;
}

const tasksContent = fs.readFileSync('specs/AGY-1-account-partner-onboarding/tasks.md', 'utf8');
const matches = [...tasksContent.matchAll(/- \[(.)\] (AGY-\d+)/g)];

for (const match of matches) {
    const checkbox = match[1];
    const key = match[2];
    const statusMd = (checkbox === 'x' || checkbox === 'X') ? 'Done' : (checkbox === '/' ? 'In Progress' : 'To Do');
    const statusJira = jiraStatuses[key] || 'Not Found';
    if (statusMd !== statusJira) {
        console.log(`Mismatch! ${key}: tasks.md=${statusMd}, Jira=${statusJira}`);
    }
}
