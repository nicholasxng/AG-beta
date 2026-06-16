import { google } from 'googleapis';

export async function readJobOpportunities(sheetId: string, accessToken: string) {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });

  const sheets = google.sheets({ version: 'v4', auth });

  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: 'A:Z', // Assumes data starts at A1
    });

    const rows = response.data.values;
    if (!rows || rows.length === 0) {
      return [];
    }

    // Assume first row is header
    const headers = rows[0];
    const dataRows = rows.slice(1);

    const parsedData = dataRows.map((row) => {
      const entry: any = {};
      headers.forEach((header, index) => {
        if (!header) return;
        const key = header.toLowerCase().trim();
        entry[key] = row[index];
        
        // Alias normalization
        if (key === 'position' || key === 'job title' || key === 'role') entry.title = row[index];
        if (key === 'organization' || key === 'org' || key === 'firm' || key === 'company name') entry.company = row[index];
        if (key === 'job description' || key === 'desc' || key === 'description') entry.description = row[index];
        if (key === 'link' || key === 'url' || key === 'job link') entry.link = row[index];
        if (key === 'status' || key === 'apply' || key === 'include' || key === 'target' || key === 'apply?') entry.status = row[index];
      });
      
      // Ensure link is captured even if header is different, from Column F (index 5)
      if (!entry.link && row[5]) {
        entry.link = row[5];
      }
      
      // Final fallback for required fields
      if (!entry.title) entry.title = entry.position || entry['job title'] || 'Untitled Role';
      if (!entry.company) entry.company = entry.organization || entry.org || 'Unknown Company';
      
      // We'll preserve the old column 10 as fallback status if not found
      if (!entry.status && row[10]) {
         entry.status = row[10];
      }

      return entry;
    });

    // Filter out jobs that don't have 'x' in the status/apply column
    return parsedData.filter(entry => entry.status?.toLowerCase() === 'x');
  } catch (error) {
    console.error('Error reading Google Sheet:', error);
    throw error;
  }
}
