const fs = require('fs');
const text = fs.readFileSync('/Users/nicholasng/.gemini/antigravity/brain/9234ba49-5f85-4978-912c-4044a5ddca1c/.system_generated/steps/2343/output.txt', 'utf8');
const jsonStr = text.substring(text.indexOf('{'));
const jiraData = JSON.parse(jsonStr);

for (const key of ['AGY-37', 'AGY-39', 'AGY-42']) {
    const issue = jiraData.issues.find(i => i.key === key);
    console.log(`${key}: Status = ${issue.fields.status.name}, Updated = ${issue.fields.updated}`);
}
