const fs = require('fs');
const content = fs.readFileSync('src/api/routes.ts', 'utf8');
const search = `    const mappedUserProfile = {
      experience: experienceString,
      skills: profile.skills || [],
      intangibles: profile.intangibles || "",
      motivations: profile.motivations || "",
      nextRole: profile.nextRole || "",
      status: profile.status || "VERIFYING",
    };`;
const replace = `    const mappedUserProfile = {
      name: profile.name || "",
      experience: experienceString,
      skills: profile.skills || [],
      intangibles: profile.intangibles || "",
      motivations: profile.motivations || "",
      nextRole: profile.nextRole || "",
      status: profile.status || "VERIFYING",
    };`;
const newContent = content.replace(search, replace);
fs.writeFileSync('src/api/routes.ts', newContent);
console.log(content !== newContent ? "Replaced successfully" : "Not found");
