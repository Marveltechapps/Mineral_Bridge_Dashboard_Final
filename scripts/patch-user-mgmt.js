const fs = require("fs");
const p = require("path").join(__dirname, "../src/components/admin/UserManagement.tsx");
let s = fs.readFileSync(p, "utf8");

function removeBetween(startMarker, endMarker) {
  const a = s.indexOf(startMarker);
  const b = s.indexOf(endMarker, a);
  if (a < 0 || b < 0 || b <= a) {
    console.warn("skip", startMarker.slice(0, 40));
    return;
  }
  s = s.slice(0, a) + s.slice(b);
  console.log("removed", startMarker.slice(0, 50));
}

removeBetween(
  "                        {/* Pre-homepage details verification",
  "                        {/* Personal Information (mirrors app profile) */}",
);

const opHist =
  '<History className="w-6 h-6 text-emerald-500" /> Operational Activity History';
const opIdx = s.indexOf(opHist);
if (opIdx >= 0) {
  const cardStart = s.lastIndexOf(
    '<Card className="border-slate-100 shadow-none rounded-lg bg-white overflow-hidden">',
    opIdx,
  );
  const cardEnd = s.indexOf(
    '<Card className="border-slate-100 shadow-none rounded-lg bg-white p-8">',
    opIdx,
  );
  if (cardStart >= 0 && cardEnd > cardStart) {
    s = s.slice(0, cardStart) + s.slice(cardEnd);
    console.log("removed operational history");
  }
}

const facGrid = '                       <motion.div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">';
let facIdx = s.indexOf(facGrid);
if (facIdx < 0) {
  facIdx = s.indexOf(
    '                       <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">',
  );
}
if (facIdx >= 0) {
  const ordersTab = s.indexOf('                  {activeTab === "orders"', facIdx);
  const closeMotion = s.lastIndexOf("                    </motion.div>", ordersTab);
  if (closeMotion > facIdx) {
    s = s.slice(0, facIdx) + s.slice(closeMotion);
    console.log("removed facilities grid");
  }
}

s = s.replace(
  '                          <p className="text-[10px] font-bold text-slate-500 mt-6 border-t border-slate-100 pt-6">Payments are settlement-linked to blockchain events. Fiat accounts are used only for on/off-ramping. Adding a new method requires 2FA in app.</p>\n',
  "",
);

// Remove manual registration dialog
const manStart = s.indexOf('      <Dialog open={isManualRegistrationOpen}');
const manEnd = s.indexOf('      <Dialog open={!!selectedEvent && activeTab !== "notes"}', manStart);
if (manStart >= 0 && manEnd > manStart) {
  s = s.slice(0, manStart) + s.slice(manEnd);
  console.log("removed manual registration dialog");
}

// Remove open chat button block in notes
s = s.replace(
  /\s*\{selectedRegistryUser && onNavigateToEnquiries && \(\s*<div className="flex justify-end">[\s\S]*?Open chat with user[\s\S]*?<\/div>\s*\)\}\s*/,
  "\n",
);

s = s.replace(
  "Send a request for additional KYC document(s) to this user. They will receive a notification in the app.",
  "Send a request for additional KYC document(s). Choose app notification, email, or both.",
);

const kycSendVia = `            <motion.div className="grid gap-2">
              <Label>Send via</Label>
              <Select value={kycRequestSentVia} onValueChange={(v) => setKycRequestSentVia(v as "app" | "email" | "both")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="app">App notification</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                  <SelectItem value="both">App notification and email</SelectItem>
                </SelectContent>
              </Select>
            </motion.div>`;

if (!s.includes("kycRequestSentVia") || !s.includes('value={kycRequestSentVia}')) {
  s = s.replace(
    /(<Dialog open=\{kycRequestDocDialogOpen\}[\s\S]*?<\/div>\s*<\/motion.div>\s*<DialogFooter>)/,
    (m) => m.replace("</div>\n          </motion.div>", `</div>\n${kycSendVia.replace(/motion\./g, "")}\n          </div>`),
  );
}

// Fix accidental motion.div if any
s = s.replace(/<\/motion\.motion.div>/g, "</div>");
s = s.replace(/<motion\.div className="grid gap-2">/g, '<motion.div className="grid gap-2">'.replace("motion.", ""));

const contactDialog = `
      <Dialog open={contactDialogOpen} onOpenChange={setContactDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Contact user</DialogTitle>
            <DialogDescription>Send a message to {selectedRegistryUser?.name ?? "this user"} via app notification or email.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Subject</Label>
              <Input value={contactTitle} onChange={(e) => setContactTitle(e.target.value)} placeholder="Message from Mineral Bridge" />
            </div>
            <div className="grid gap-2">
              <Label>Message</Label>
              <Textarea value={contactBody} onChange={(e) => setContactBody(e.target.value)} placeholder="Your message to the user…" rows={4} className="resize-none" />
            </div>
            <div className="grid gap-2">
              <Label>Send via</Label>
              <Select value={contactChannel} onValueChange={(v) => setContactChannel(v as "app" | "email")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="app">App notification</SelectItem>
                  <SelectItem value="email">Email</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setContactDialogOpen(false)} disabled={contactSending}>Cancel</Button>
            <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => void handleSendContactUser()} disabled={contactSending || !contactTitle.trim() || !contactBody.trim()}>
              {contactSending ? "Sending…" : "Send"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
`;

if (!s.includes("contactDialogOpen")) {
  console.warn("contactDialogOpen state missing");
} else if (!s.includes("<Dialog open={contactDialogOpen}")) {
  s = s.replace(
    "<Dialog open={docRequestDialogOpen}",
    contactDialog + "\n      <Dialog open={docRequestDialogOpen}",
  );
  console.log("added contact dialog");
}

s = s.replace(
  'onClick={handleKycRequestDocument}',
  'onClick={() => void handleKycRequestDocument()}',
);

// Remove pre-homepage table column
s = s.replace(
  '                             <TableHead className="text-xs font-medium text-muted-foreground">Pre-homepage details</TableHead>\n',
  "",
);
s = s.replace(
  /\s*<TableCell className="py-4">\s*\{u\.detailsVerifiedAt \? \([\s\S]*?\) : \([\s\S]*?\)\}\s*<\/TableCell>\n/,
  "\n",
);

fs.writeFileSync(p, s);
console.log("wrote", p);
