import json
import re

with open('/Users/nicholasng/.gemini/antigravity/brain/9234ba49-5f85-4978-912c-4044a5ddca1c/.system_generated/steps/2343/output.txt') as f:
    text = f.read()

json_str = text[text.find('{'):]
jira_data = json.loads(json_str)
jira_statuses = {item['key']: item['fields']['status']['name'] for item in jira_data['issues']}

with open('specs/AGY-1-account-partner-onboarding/tasks.md') as f:
    tasks_content = f.read()

matches = re.findall(r'- \[(.)\] (AGY-\d+)', tasks_content)

for checkbox, key in matches:
    status_md = 'Done' if checkbox == 'x' or checkbox == 'X' else ('In Progress' if checkbox == '/' else 'To Do')
    status_jira = jira_statuses.get(key, 'Not Found')
    if status_md != status_jira:
        print(f"Mismatch! {key}: tasks.md={status_md}, Jira={status_jira}")
