// The two invented documents of the reading format's demo, and the ready answers about them. No real customer, no model.
export type Punkt = { id: string; tekst: string; enkelt: string };
export type Del = { id: string; tittel: string; punkter: Punkt[]; andre: string; steg?: boolean };
export type Dok = {
  navn: string; tittel: string; linje: string; deler: Del[]; slutt: string;
  handlinger: { id: string; navn: string; sporsmal: string }[];
  panel: { tittel: string; hilsen: string; plassholder: string };
  start: string[]; fritt: { hvis: RegExp; svar: string }[]; vetIkke: string; menneske: string;
};

const AVTALE: Dok = {
  navn: "Avtale", tittel: "Driftsavtale for nettsted", linje: "Oppdiktet avtale mellom Eksempelbyrået AS og Fjordlys Kafé AS",
  slutt: "Her står signeringen i den ekte avtalen.",
  handlinger: [
    { id: "forklar", navn: "Forklar enklere", sporsmal: "Forklar dette enklere" },
    { id: "andre", navn: "Hva betyr det for oss?", sporsmal: "Hva betyr dette for oss?" },
  ],
  panel: {
    tittel: "Spør om avtalen", plassholder: "Spør om avtalen …",
    hilsen: "Hva lurer du på? Jeg svarer bare ut fra det som står i avtalen. Du kan også markere tekst og spørre om akkurat den.",
  },
  start: ["Hvordan sier vi opp?", "Hva er ikke med i prisen?", "Hva skjer hvis nettsiden er nede?"],
  menneske: "Spør Eksempelbyrået",
  vetIkke: "Det står ikke noe om det i avtalen, så det kan jeg ikke svare på. Spør heller oss direkte.\n\n[Spør Eksempelbyrået](#menneske)",
  deler: [
    { id: "p1", tittel: "1. Hva avtalen gjelder", andre: "Vi tar oss av nettstedet, og dere slipper å tenke på det tekniske. Avtalen har ingen sluttdato, så dere må si fra selv hvis dere vil avslutte. Se [punkt 6.1](#p6-1).", punkter: [
      { id: "p1-1", tekst: "Eksempelbyrået drifter og vedlikeholder nettstedet fjordlys.example for kunden.", enkelt: "Byrået holder nettstedet i gang og i orden. Dere eier innholdet og bruker siden som før." },
      { id: "p1-2", tekst: "Avtalen gjelder fra 1. februar 2027 og løper til en av partene sier den opp.", enkelt: "Avtalen starter 1. februar 2027. Den varer til dere eller byrået sier den opp, og det finnes ingen fast sluttdato." },
    ] },
    { id: "p2", tittel: "2. Dette er med", andre: "Dere har to timer hjelp i måneden inkludert. Bruker dere dem ikke, forsvinner de når måneden er over. Vil dere ha noe nytt, som en ny side, får dere en egen pris på det.", punkter: [
      { id: "p2-1", tekst: "Drift på server i Norden, sikkerhetsoppdateringer hver uke og overvåking hele døgnet.", enkelt: "Nettstedet ligger på en server i Norden. Det blir oppdatert hver uke, og et system følger med dag og natt." },
      { id: "p2-2", tekst: "Inntil to timer arbeid i måneden. Ubrukte timer overføres ikke til neste måned.", enkelt: "Dere får opptil to timer hjelp hver måned. Timer dere ikke bruker, kan ikke spares." },
      { id: "p2-3", tekst: "Nye sider, nytt design og nye funksjoner er ikke med. Slikt arbeid bestilles og betales for seg.", enkelt: "Avtalen dekker vedlikehold av det dere har. Alt nytt koster ekstra, og dere bestiller det før noe settes i gang." },
    ] },
    { id: "p3", tittel: "3. Oppetid og hjelp", andre: "Går siden ned en tirsdag formiddag, skal dere få svar innen fire timer. Går den ned lørdag kveld, regnes tiden fra mandag klokken 08. Har dere mest trafikk i helgene, bør dere ta det opp før dere godtar.", punkter: [
      { id: "p3-1", tekst: "Leverandøren skal holde nettstedet tilgjengelig minst 99,5 prosent av tiden, målt per kalendermåned. Varslet vedlikehold regnes ikke med.", enkelt: "Nettstedet skal nesten alltid være oppe. 99,5 prosent betyr at det kan være nede i til sammen rundt tre og en halv time i måneden. Vedlikehold dere har fått beskjed om, teller ikke." },
      { id: "p3-2", tekst: "Kritiske feil besvares innen fire timer på hverdager mellom klokken 08 og 16. Andre henvendelser besvares innen to virkedager.", enkelt: "Er noe alvorlig galt, får dere svar innen fire arbeidstimer. Andre spørsmål får svar innen to virkedager. Fristen gjelder når dere får svar, ikke når feilen er rettet." },
    ] },
    { id: "p4", tittel: "4. Pris og betaling", andre: "Dere betaler 4 470 kroner uten mva. hvert kvartal, på forskudd. Bruker dere mer enn to timer hjelp i en måned, kommer det 1 290 kroner per time i tillegg.", punkter: [
      { id: "p4-1", tekst: "Prisen er 1 490 kroner i måneden uten merverdiavgift, og faktureres forskuddsvis hvert kvartal.", enkelt: "Det koster 1 490 kroner i måneden, pluss mva. Regningen kommer fire ganger i året og gjelder de neste tre månedene." },
      { id: "p4-2", tekst: "Arbeid utover timene i punkt 2.2 koster 1 290 kroner per time uten merverdiavgift.", enkelt: "Når de to inkluderte timene er brukt, koster hver ekstra time 1 290 kroner, pluss mva." },
      { id: "p4-3", tekst: "Prisene kan justeres én gang i året, 1. januar, med endringen i konsumprisindeksen. Større endringer varsles tre måneder før.", enkelt: "Prisen kan følge den vanlige prisstigningen hvert nyttår. Skal den opp mer enn det, får dere beskjed tre måneder før." },
    ] },
    { id: "p5", tittel: "5. Sikkerhetskopi", andre: "Sletter noen en side ved et uhell, kan den hentes tilbake hvis dere sier fra innen 30 dager. Jobben bruker av de to timene deres.", punkter: [
      { id: "p5-1", tekst: "Nettstedet kopieres hver natt. Kopiene beholdes i 30 dager og lagres et annet sted enn nettstedet.", enkelt: "Det tas en reservekopi hver natt. Dere kan gå opptil 30 dager tilbake i tid." },
      { id: "p5-2", tekst: "Kunden kan be om å få nettstedet gjenopprettet fra en kopi. Arbeidet trekkes av timene i punkt 2.2.", enkelt: "Dere kan få hentet tilbake en eldre utgave av siden. Tiden det tar, går av de to timene dere har hver måned." },
    ] },
    { id: "p6", tittel: "6. Oppsigelse", andre: "Regn med tre til fire måneder fra dere sier opp til avtalen er slutt. Dere får med dere hele nettstedet, så dere kan flytte det til noen andre.", punkter: [
      { id: "p6-1", tekst: "Begge parter kan si opp avtalen skriftlig med tre måneders varsel. Fristen regnes fra den første i måneden etter at oppsigelsen er mottatt.", enkelt: "Dere kan si opp når dere vil, men avtalen varer i tre måneder til. Tiden begynner å løpe ved neste månedsskifte.\n\n**Eksempel:** Sier dere opp 10. mars, regnes fristen fra 1. april. Da er siste dag 30. juni." },
      { id: "p6-2", tekst: "Ved opphør får kunden en full kopi av nettstedet innen 14 dager. Forskuddsbetalt beløp for tiden etter opphør betales tilbake.", enkelt: "Når avtalen er slutt, får dere hele nettstedet utlevert innen to uker. Har dere betalt for måneder dere ikke bruker, får dere pengene igjen." },
    ] },
    { id: "p7", tittel: "7. Ansvar", andre: "Går noe galt, kan dere i ett år med dagens pris få høyst 17 880 kroner i erstatning. Tapt salg dekkes ikke. Er det viktig for dere, bør dere spørre om det før dere godtar.", punkter: [
      { id: "p7-1", tekst: "Leverandørens samlede ansvar er begrenset til det kunden har betalt for avtalen de siste tolv månedene.", enkelt: "Gjør byrået en feil, er det et tak på hvor mye dere kan kreve. Taket er det dere har betalt det siste året." },
      { id: "p7-2", tekst: "Partene er ikke ansvarlige for indirekte tap, som tapt omsetning. Begrensningen gjelder ikke ved grov uaktsomhet eller forsett.", enkelt: "Taper dere salg fordi siden er nede, får dere ikke det dekket. Unntaket er hvis noen har vært svært uforsiktige eller gjort det med vilje." },
    ] },
    { id: "p8", tittel: "8. Personopplysninger", andre: "Har dere et kontaktskjema eller bordbestilling, behandler byrået opplysninger om gjestene deres. Da trenger dere databehandleravtalen også.", punkter: [
      { id: "p8-1", tekst: "Leverandøren behandler personopplysninger på vegne av kunden. Det reguleres av en egen databehandleravtale.", enkelt: "Byrået får tilgang til opplysninger om folk som bruker nettstedet. Hva de kan gjøre med dem, står i en egen avtale." },
    ] },
  ],
  fritt: [
    { hvis: /10\. ?mars|når er vi (ute|ferdig)|hvor lang tid/i, svar: "Fristen er tre måneder fra neste månedsskifte. Sier dere opp i dag, er dere ute om tre til fire måneder. Se [punkt 6.1](#p6-1)." },
    { hvis: /si(er)? .*opp|oppsig|avslutt|bytte|slutte/i, svar: "Dere sier opp skriftlig, og da varer avtalen i tre måneder til. Fristen regnes fra den første i neste måned. Se [punkt 6.1](#p6-1).\n\nEtterpå får dere:\n\n- en full kopi av nettstedet innen 14 dager\n- tilbake penger dere har betalt på forskudd\n\nDet står i [punkt 6.2](#p6-2)." },
    { hvis: /ikke med|ekstra|utover|ny side|nettbutikk|design|funksjon/i, svar: "Dette er ikke med i prisen:\n\n- nye sider, nytt design og nye funksjoner ([punkt 2.3](#p2-3))\n- arbeid utover to timer i måneden, som koster 1 290 kroner per time ([punkt 4.2](#p4-2))\n\nPrisene er uten mva." },
    { hvis: /nede|oppetid|krasj|virker ikke|helg|feil/i, svar: "Er det en kritisk feil, får dere svar innen fire timer på hverdager mellom 08 og 16. Det gjelder ikke i helgene. Se [punkt 3.2](#p3-2).\n\nNettstedet skal være oppe minst 99,5 prosent av tiden hver måned, etter [punkt 3.1](#p3-1). Tapt salg dekkes ikke ([punkt 7.2](#p7-2))." },
    { hvis: /pris|kost|betal|faktura|dyrt|mva/i, svar: "Dere betaler 1 490 kroner i måneden uten mva. Det blir 4 470 kroner per kvartal, på forskudd. Se [punkt 4.1](#p4-1).\n\nPrisen kan følge prisstigningen én gang i året ([punkt 4.3](#p4-3))." },
    { hvis: /kopi|backup|slett|gjenopprett/i, svar: "Det tas en kopi hver natt, og dere kan gå 30 dager tilbake. Se [punkt 5.1](#p5-1)." },
    { hvis: /ansvar|erstat|tap|hack/i, svar: "Dere kan høyst kreve det dere har betalt de siste tolv månedene ([punkt 7.1](#p7-1)). Tapt salg dekkes ikke, med mindre noen har vært grovt uaktsomme ([punkt 7.2](#p7-2))." },
    { hvis: /person|gdpr|databehandler/i, svar: "Det står i en egen databehandleravtale. Se [punkt 8.1](#p8-1)." },
  ],
};

const HJELP: Dok = {
  navn: "Hjelpeartikkel", tittel: "Slå på tofaktor for innloggingen", linje: "Oppdiktet hjelpeartikkel",
  slutt: "Oppdatert 14. desember 2026",
  handlinger: [
    { id: "forklar", navn: "Forklar enklere", sporsmal: "Forklar dette enklere" },
    { id: "andre", navn: "Gi et eksempel", sporsmal: "Gi et eksempel på dette" },
  ],
  panel: {
    tittel: "Spør om artikkelen", plassholder: "Spør om hjelp …",
    hilsen: "Hva står du fast på? Jeg svarer ut fra hjelpeartiklene. Du kan også markere tekst og spørre om akkurat den.",
  },
  start: ["Jeg har mistet telefonen", "Koden virker ikke", "Kan kollegaen min bruke samme kode?"],
  menneske: "Meld en sak",
  vetIkke: "Det finner jeg ikke i hjelpeartiklene. Meld det som en sak, så svarer vi deg.\n\n[Meld en sak](#menneske)",
  deler: [
    { id: "h1", tittel: "Hvorfor tofaktor?", andre: "Tenk deg at noen har gjettet passordet ditt. Uten tofaktor er de inne. Med tofaktor blir de stoppet, for koden ligger på telefonen din.", punkter: [
      { id: "h1-1", tekst: "Med tofaktor trenger du både passordet og en kode fra telefonen. Får noen tak i passordet ditt, kommer de likevel ikke inn.", enkelt: "Du låser døra med to låser. Passordet er den ene, og koden på telefonen er den andre. Ingen kommer inn med bare den ene." },
    ] },
    { id: "h2", tittel: "Før du begynner", andre: "Bruker du allerede en app som husker passordene dine, kan den ofte lage koder også. Da trenger du ikke installere noe nytt.", punkter: [
      { id: "h2-1", tekst: "Du trenger en autentiseringsapp på telefonen. Mange passordapper har dette innebygd.", enkelt: "Det er en app som viser en ny kode hvert halve minutt. Du bruker koden når du logger inn." },
    ] },
    { id: "h3", tittel: "Slik gjør du", steg: true, andre: "Appen viser for eksempel 482 913. Du skriver 482913 i feltet før tiden er ute. Rekker du det ikke, bruker du bare den neste koden.", punkter: [
      { id: "h3-1", tekst: "Logg inn og åpne profilen din.", enkelt: "Trykk på navnet ditt øverst til høyre når du er logget inn, og velg Profil." },
      { id: "h3-2", tekst: "Velg «Slå på tofaktor».", enkelt: "Knappen står under Sikkerhet på profilsiden." },
      { id: "h3-3", tekst: "Skann QR-koden på skjermen med autentiseringsappen.", enkelt: "Åpne appen på telefonen, trykk på pluss og hold kameraet mot firkanten på skjermen. Da kjenner appen igjen kontoen din." },
      { id: "h3-4", tekst: "Skriv inn koden på seks sifre som appen viser. Koden byttes hvert 30. sekund.", enkelt: "Appen viser seks tall. Skriv dem inn før de byttes. Rekker du det ikke, venter du på de neste." },
    ] },
    { id: "h4", tittel: "Ta vare på reservekodene", andre: "Skriv dem ut og legg dem i samme skuff som passet ditt. Mister du telefonen på ferie, kan noen hjemme lese opp en kode for deg.", punkter: [
      { id: "h4-1", tekst: "Du får ti reservekoder. Hver kode virker én gang. Lagre dem et annet sted enn på telefonen.", enkelt: "Reservekodene er ekstranøkler. Du trenger dem hvis telefonen er borte, og derfor må de ikke ligge på telefonen." },
    ] },
    { id: "h5", tittel: "Når du får ny telefon", andre: "Du kjøper ny telefon på lørdag. Sett opp appen på den nye først, prøv å logge inn, og nullstill den gamle etterpå.", punkter: [
      { id: "h5-1", tekst: "Flytt appen til den nye telefonen før du sletter den gamle. Har du alt mistet den, logger du inn med en reservekode og slår på tofaktor på nytt.", enkelt: "Vent med å slette den gamle telefonen til den nye viser koder. Er den gamle borte, bruker du en av reservekodene." },
    ] },
    { id: "h6", tittel: "Koden virker ikke", andre: "Går telefonen to minutter for sakte, viser appen koden som gjaldt for to minutter siden. Da får du beskjed om at koden er feil.", punkter: [
      { id: "h6-1", tekst: "Sjekk at klokken på telefonen stilles automatisk. Går den feil, blir koden feil også.", enkelt: "Koden regnes ut fra klokken. Er klokken på telefonen feil, stemmer ikke koden." },
    ] },
  ],
  fritt: [
    { hvis: /mistet|stjålet|borte|ny telefon/i, svar: "Logg inn med en av reservekodene dine, og slå på tofaktor på nytt på den nye telefonen. Se [Når du får ny telefon](#h5-1).\n\nHar du ikke reservekodene heller, må vi hjelpe deg inn.\n\n[Meld en sak](#menneske)" },
    { hvis: /virker ikke|feil kode|ugyldig|klokk/i, svar: "Gjør dette:\n\n1. Åpne innstillingene for dato og tid på telefonen.\n2. Slå på automatisk klokkeslett.\n3. Prøv med den neste koden appen viser.\n\nKoden regnes ut fra klokken. Se [Koden virker ikke](#h6-1)." },
    { hvis: /reserve/i, svar: "Du får ti reservekoder, og hver av dem virker én gang. Lagre dem et annet sted enn på telefonen. Se [Ta vare på reservekodene](#h4-1)." },
    { hvis: /app|hvilken/i, svar: "Du kan bruke hvilken som helst autentiseringsapp. Mange passordapper har det innebygd. Se [Før du begynner](#h2-1)." },
    { hvis: /qr|skann|sett.* opp|slå.* på/i, svar: "Åpne profilen din, velg «Slå på tofaktor» og skann koden med appen. Se [Slik gjør du](#h3-1)." },
  ],
};

/** «1 290» and «punkt 2.2» never break over two lines. */
const samlet = <T>(x: T): T => {
  if (typeof x === "string") return x.replace(/(\d) (\d{3})/g, "$1\u00a0$2").replace(/punkt (\d)/g, "punkt\u00a0$1") as T;
  if (x instanceof RegExp) return x;
  if (Array.isArray(x)) return x.map(samlet) as T;
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, samlet(v)])) as T;
  return x;
};

export const DOKER = { avtale: samlet(AVTALE), hjelp: samlet(HJELP) };
export type DokId = keyof typeof DOKER;
