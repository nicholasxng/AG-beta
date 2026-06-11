import { google } from 'googleapis';

export async function readGoogleDoc(documentId: string, accessToken: string): Promise<string> {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });

  const docs = google.docs({ version: 'v1', auth });

  try {
    const res = await docs.documents.get({
      documentId,
    });

    const content = res.data.body?.content;
    if (!content) return '';

    return extractTextFromDoc(content);
  } catch (error) {
    console.error('Error reading Google Doc:', error);
    throw error;
  }
}

export async function createGoogleDoc(title: string, markdownContent: string, accessToken: string): Promise<string> {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });

  const docs = google.docs({ version: 'v1', auth });
  const drive = google.drive({ version: 'v3', auth });

  try {
    // 1. Create a blank document
    const createRes = await docs.documents.create({
      requestBody: { title },
    });

    const documentId = createRes.data.documentId;
    if (!documentId) throw new Error('Failed to create Google Doc');

    // 2. Insert the content (Note: Simple text insertion, could be improved with formatting)
    await docs.documents.batchUpdate({
      documentId,
      requestBody: {
        requests: [
          {
            insertText: {
              location: { index: 1 },
              text: markdownContent,
            },
          },
        ],
      },
    });

    return documentId;
  } catch (error) {
    console.error('Error creating Google Doc:', error);
    throw error;
  }
}

function extractTextFromDoc(content: any[]): string {
  let text = '';
  content.forEach((element) => {
    if (element.paragraph) {
      element.paragraph.elements.forEach((el: any) => {
        if (el.textRun) {
          text += el.textRun.content;
        }
      });
    } else if (element.table) {
      element.table.tableRows.forEach((row: any) => {
        row.tableCells.forEach((cell: any) => {
          text += extractTextFromDoc(cell.content);
        });
      });
    } else if (element.tableOfContents) {
      text += extractTextFromDoc(element.tableOfContents.content);
    }
  });
  return text;
}
