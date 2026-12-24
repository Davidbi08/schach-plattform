import { Chess, type Square } from "chess.js";
import exerciseData from "./learning-path-exercises.json" with { type: "json" };

export const LEARNING_SKILL_LEVELS = [
  "beginner",
  "advanced_beginner",
  "intermediate",
  "advanced",
  "expert",
] as const;

export type LearningSkillLevel = (typeof LEARNING_SKILL_LEVELS)[number];
export type RatingSkillLevel = "beginner" | "casual" | "intermediate" | "advanced" | "expert";
export type LearningLessonKind = "lesson" | "exercise" | "checkpoint";

export const LEARNING_SKILL_LEVEL_LABELS: Record<LearningSkillLevel, string> = {
  beginner: "Anfänger",
  advanced_beginner: "Fortgeschrittener Anfänger",
  intermediate: "Mittelstufe",
  advanced: "Fortgeschritten",
  expert: "Experte",
};

const ratingLevelToLearningLevel: Record<RatingSkillLevel, LearningSkillLevel> = {
  beginner: "beginner",
  casual: "advanced_beginner",
  intermediate: "intermediate",
  advanced: "advanced",
  expert: "expert",
};

export function toLearningSkillLevel(level: RatingSkillLevel): LearningSkillLevel {
  return ratingLevelToLearningLevel[level];
}

type CuratedExercise = {
  id: string;
  sourceId?: string;
  rating: number;
  themes: string[];
  fen: string;
  moves: string[];
  setupMove?: string;
  source?: "tactics" | "endgame";
};

type LearningTask =
  | { kind: "puzzle"; puzzleId: string }
  | { kind: "custom"; fen: string; moves: string[] };

export type LearningPathLesson = {
  id: string;
  kind: LearningLessonKind;
  title: string;
  introduction: string;
  example: string;
  taskPrompt: string;
  explanation: string;
  task: LearningTask;
};

export type LearningPathIsland = {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  lessons: LearningPathLesson[];
  relatedTraining?: { label: string; href: string }[];
};

export type LearningPath = {
  skillLevel: LearningSkillLevel;
  title: string;
  tagline: string;
  islands: LearningPathIsland[];
};

export type ResolvedLearningTask = {
  fen: string;
  moves: string[];
  rating?: number;
  themes?: string[];
  source?: "tactics" | "endgame";
};

const exercises = exerciseData as CuratedExercise[];
const exerciseById = new Map(exercises.map((exercise) => [exercise.id, exercise]));

function lesson(
  id: string,
  kind: LearningLessonKind,
  title: string,
  introduction: string,
  example: string,
  taskPrompt: string,
  explanation: string,
  task: LearningTask,
): LearningPathLesson {
  return { id, kind, title, introduction, example, taskPrompt, explanation, task };
}

function puzzle(puzzleId: string): LearningTask {
  return { kind: "puzzle", puzzleId };
}

function custom(fen: string, ...moves: string[]): LearningTask {
  return { kind: "custom", fen, moves };
}

function customFromMoves(movesBefore: string[], solution: string): LearningTask {
  const game = new Chess();
  for (const move of movesBefore) applyUci(game, move);
  return { kind: "custom", fen: game.fen(), moves: [solution] };
}

function applyUci(game: Chess, uci: string) {
  const match = uci.match(/^([a-h][1-8])([a-h][1-8])([qrbn])?$/);
  if (!match) throw new Error(`Ungültiger Lernpfad-Zug: ${uci}`);
  return game.move({
    from: match[1] as Square,
    to: match[2] as Square,
    ...(match[3] ? { promotion: match[3] as "q" | "r" | "b" | "n" } : {}),
  });
}

export function resolveLearningTask(lessonData: LearningPathLesson): ResolvedLearningTask {
  if (lessonData.task.kind === "custom") {
    return { fen: lessonData.task.fen, moves: lessonData.task.moves };
  }

  const exercise = exerciseById.get(lessonData.task.puzzleId);
  if (!exercise) throw new Error(`Lernpfad-Aufgabe fehlt: ${lessonData.task.puzzleId}`);
  const game = new Chess(exercise.fen);
  if (exercise.setupMove) applyUci(game, exercise.setupMove);
  return {
    fen: game.fen(),
    moves: exercise.moves,
    rating: exercise.rating,
    themes: exercise.themes,
    source: exercise.source,
  };
}

export function getLearningPath(level: LearningSkillLevel): LearningPath {
  return learningPaths[level];
}

export const learningPaths: Record<LearningSkillLevel, LearningPath> = {
  beginner: {
    skillLevel: "beginner",
    title: "Dein Weg zum besseren Schach",
    tagline: "Sicher starten, Muster erkennen und erste Pläne umsetzen.",
    islands: [
      {
        id: "orientation",
        title: "Grundlagen & Orientierung",
        subtitle: "Brett, Zentrum, Entwicklung",
        description: "Du lernst, Räume auf dem Brett zu lesen und Figuren mit einem klaren Zweck ins Spiel zu bringen.",
        relatedTraining: [{ label: "Schachregeln vertiefen", href: "/lernen/regeln" }],
        lessons: [
          lesson("beginner-center", "lesson", "Das Zentrum öffnen", "Zentrale Bauern geben deinen Figuren Platz und nehmen Einfluss auf wichtige Felder.", "Ein Bauer auf e4 kontrolliert d5 und f5 und öffnet Linien für Läufer und Dame.", "Öffne das Zentrum mit einem Zug, der Raum gewinnt und Figuren entwickelt.", "Der Vorstoß e4 beansprucht das Zentrum und gibt dem Läufer f1 sowie der Dame c1 freie Diagonalen.", custom("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", "e2e4")),
          lesson("beginner-knight", "exercise", "Den Springer entwickeln", "Springer gehören früh ins Zentrum: Von dort aus greifen sie mehr Felder an und helfen bei der Rochade.", "Nach 1. e4 e5 ist Nf3 ein natürlicher Zug: Der Springer greift e5 an und macht den Weg zur kurzen Rochade frei.", "Entwickle den Königsflügel-Springer auf ein aktives Feld.", "Nf3 entwickelt eine Figur mit Tempo gegen den schwarzen Bauern auf e5 und bringt den König der Rochade näher.", custom("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "g1f3")),
          lesson("beginner-opening-idea", "checkpoint", "Ein einfaches Mattbild", "Schachmatt bedeutet: Der König steht im Schach und kann weder fliehen noch den Angriff abwehren.", "Eine Dame kann den König mattsetzen, wenn der eigene König die Fluchtfelder deckt.", "Führe den Mattzug aus und prüfe, ob dem König ein Fluchtfeld bleibt.", "Die Dame gibt auf g7 Schach. Der weiße König deckt die Dame und kontrolliert die Fluchtfelder.", custom("7k/8/5KQ1/8/8/8/8/8 w - - 0 1", "g6g7")),
        ],
      },
      {
        id: "tactics",
        title: "Taktisches Verständnis",
        subtitle: "Gabel, Fesselung, ungedeckte Figur",
        description: "Du beginnst, gegnerische Figuren nicht nur einzeln, sondern als Ziele in einer Stellung zu sehen.",
        relatedTraining: [{ label: "Taktikaufgaben", href: "/taktik" }],
        lessons: [
          lesson("beginner-fork", "lesson", "Zwei Ziele zugleich", "Eine Gabel greift mit einem Zug mehrere Ziele an. Der Gegner kann meist nur eines davon retten.", "Ein Springer kann gleichzeitig König und Dame angreifen; nach dem Königszug bleibt die Dame schlagbar.", "Finde den Zug, der zwei wertvolle Ziele gleichzeitig unter Druck setzt.", "Die Gabel erzeugt zwei Drohungen. Achte nach jedem Gegenzug darauf, welches Ziel ungedeckt bleibt.", puzzle("tactics-256")),
          lesson("beginner-pin", "exercise", "Die Fesselung nutzen", "Eine gefesselte Figur kann nicht frei ziehen, wenn dadurch König oder Dame angegriffen würde.", "Ein Läufer hinter einer gegnerischen Figur kann diese an die Dame dahinter binden.", "Nutze die Fesselung, um den nächsten taktischen Schlag vorzubereiten.", "Der Zug bindet eine wichtige Figur an ihren Platz; dadurch entsteht die Gelegenheit, Material oder eine Mattdrohung zu gewinnen.", puzzle("tactics-extra-22563")),
          lesson("beginner-hanging-piece", "checkpoint", "Ungedeckte Figuren finden", "Vor jedem Zug lohnt ein kurzer Blick: Welche gegnerische Figur wird nicht ausreichend verteidigt?", "Wenn eine Figur mehr wert ist als der Angreifer und kein Gegenschlag droht, kann ein Abtausch Material gewinnen.", "Entdecke die ungedeckte Figur und wähle den konkreten Gewinnzug.", "Die Lösung nutzt eine Figur, die nach dem Zug nicht mehr sinnvoll gedeckt werden kann. Zähle danach die verbleibenden Angriffe.", puzzle("tactics-extra-22492")),
        ],
      },
      {
        id: "first-endgames",
        title: "Eröffnung & einfache Endspiele",
        subtitle: "Freibauer, Umwandlung, Mattbild",
        description: "Du verbindest einfache Eröffnungsprinzipien mit klaren Zielen im Endspiel.",
        relatedTraining: [
          { label: "Endspiele", href: "/lernen/endspiele" },
          { label: "Mattsetzen", href: "/lernen/mattsetzen" },
        ],
        lessons: [
          lesson("beginner-pawn-endgame", "lesson", "Den Freibauern begleiten", "Im Bauernendspiel entscheidet oft das Zusammenspiel aus König und Freibauer.", "Ein König, der den eigenen Bauern begleitet, kann den gegnerischen König von der Umwandlung ablenken.", "Berechne den Bauernlauf so, dass dein Freibauer zuerst durchkommt.", "Der weiße König dringt vor, während der Freibauer auf der b-Linie den gegnerischen König bindet.", puzzle("endgame-beginner-pawn")),
          lesson("beginner-mating-net", "exercise", "Turmendspiel vereinfachen", "Im Turmendspiel ist ein Abtausch nur dann gut, wenn das entstehende Bauernendspiel gewonnen bleibt.", "Ein aktiver Turm kann die gegnerische Grundreihe erreichen und dadurch den König in eine passive Verteidigung zwingen.", "Finde die Abwicklung, die in ein gewonnenes Endspiel führt.", "Der Turmtausch führt in ein Endspiel, in dem der König aktiv wird und der gegnerische König keine ausreichende Gegenwehr hat.", puzzle("endgame-beginner-rook")),
          lesson("beginner-promotion", "checkpoint", "Den Bauern umwandeln", "Ein Bauer, der die letzte Reihe erreicht, wird zu einer stärkeren Figur. Meist ist die Dame die beste Wahl.", "Ein Bauer auf a7 kann mit a8=-Dame sofort zur stärksten Figur werden.", "Führe den Bauern bis zur letzten Reihe und wähle die Umwandlung.", "Die Umwandlung schafft eine Dame und entscheidet die Stellung. Bei der Promotion musst du die gewünschte Figur ausdrücklich wählen.", custom("8/P7/8/8/8/6k1/8/7K w - - 0 1", "a7a8q")),
        ],
      },
    ],
  },
  advanced_beginner: {
    skillLevel: "advanced_beginner",
    title: "Dein Weg zum besseren Schach",
    tagline: "Aktive Figuren, einfache Kombinationen und erste Endspielpläne.",
    islands: [
      {
        id: "activity",
        title: "Figurenaktivität & Königssicherheit",
        subtitle: "Entwicklung, offene Linien, Rochade",
        description: "Du lernst, Figuren nicht nur zu entwickeln, sondern sie auf aktive Felder mit konkreten Aufgaben zu bringen.",
        relatedTraining: [{ label: "Eröffnungen", href: "/repertoire" }],
        lessons: [
          lesson("advanced-beginner-opening-mate", "lesson", "Den Läufer aktiv entwickeln", "Ein Läufer wird stark, wenn er eine Diagonale mit einem klaren Ziel erhält.", "Im Spanischen Läuferspiel greift Lb5 den Springer c6 an und erhöht indirekt den Druck auf e5.", "Entwickle den Läufer auf die aktive Diagonale und stelle eine konkrete Frage.", "Lb5 greift den Springer an, der den e5-Bauern deckt. Die Entwicklung verbindet Raumgewinn mit Druck.", customFromMoves(["e2e4", "e7e5", "g1f3", "b8c6"], "f1b5")),
          lesson("advanced-beginner-fork", "exercise", "Entwicklung im Sizilianer", "In offenen Stellungen zählt die Reihenfolge: Entwickle mit Tempo und halte den König sicher.", "Nach ...a6 ist Lg5 eine aktive Entwicklungsentscheidung, die den Springer f6 an die Dame bindet.", "Setze den Läufer auf die aktive Diagonale und prüfe, welche Figur gebunden wird.", "Lg5 entwickelt den Läufer und setzt den Springer f6 unter Druck. Die Stellung bleibt dynamisch, statt Material ohne Plan zu tauschen.", customFromMoves(["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6"], "c1g5")),
          lesson("advanced-beginner-pin", "checkpoint", "Den Bauernhebel vorbereiten", "Ein Bauernhebel ist stärker, wenn Figuren entwickelt und der König in Sicherheit ist.", "In der Italienischen Partie bereitet c3 den Vorstoß d4 vor und baut ein stabiles Zentrum.", "Bereite den zentralen Vorstoß vor, ohne die Entwicklung zu vernachlässigen.", "c3 stützt d4. Dadurch kannst du das Zentrum später öffnen, während König und Figuren bereits koordiniert sind.", customFromMoves(["e2e4", "e7e5", "g1f3", "b8c6", "f1c4", "g8f6", "d2d3", "f8c5", "e1g1", "d7d6"], "c2c3")),
        ],
      },
      {
        id: "combination",
        title: "Taktik & Kombinationen",
        subtitle: "Spieß, Abzug, Bauernhebel",
        description: "Gabeln, Fesselungen und Abzüge werden zu einer kurzen, berechenbaren Zugfolge verbunden.",
        relatedTraining: [{ label: "Taktikaufgaben", href: "/taktik" }],
        lessons: [
          lesson("advanced-beginner-skewer", "lesson", "Der Spieß", "Beim Spieß muss die wertvollere Figur zuerst ausweichen; dahinter kann die zweite Figur verloren gehen.", "Ein Turm kann König und Dame auf derselben Linie angreifen und nach dem Königszug die Dame schlagen.", "Finde den Linienangriff, der die zweite Figur dahinter freilegt.", "Der erste Angriff zwingt die wertvollere Figur zum Zug. Danach wird das dahinterliegende Ziel erreichbar.", puzzle("tactics-extra-24884")),
          lesson("advanced-beginner-discovered", "exercise", "Abzug mit Doppeldrohung", "Bei einem Abzug bewegt sich die vordere Figur und öffnet gleichzeitig den Angriff einer dahinterstehenden Figur.", "Ein Springer kann mit Schach wegziehen und dadurch den Turm hinter ihm auf die Dame richten.", "Berechne den Abzug und die Antwort, die den größten Gewinn sichert.", "Der Zug öffnet eine zweite Angriffslinie. Die Kombination funktioniert, weil der Gegner nicht beide Drohungen gleichzeitig abwehren kann.", puzzle("tactics-417")),
          lesson("advanced-beginner-sacrifice", "checkpoint", "Opfer mit konkretem Ziel", "Ein Opfer ist nur dann gut, wenn die Folge erzwungen oder der gewonnene Vorteil klar ist.", "Ein Figurenopfer kann den König auf ein ungünstiges Feld locken und anschließend eine Mattdrohung ermöglichen.", "Prüfe, ob das Opfer eine erzwungene Fortsetzung eröffnet.", "Die Lösung opfert nicht auf Verdacht: Jede Antwort führt in eine konkrete taktische Folge mit entscheidendem Vorteil.", puzzle("tactics-extra-26182")),
        ],
      },
      {
        id: "opening-pawn-endgames",
        title: "Eröffnungsverstehen & Bauernendspiele",
        subtitle: "Zentrum, Freibauer, Zugzwang",
        description: "Du verbindest die Idee hinter Eröffnungszügen mit dem Timing einfacher Bauernendspiele.",
        relatedTraining: [
          { label: "Eröffnungen", href: "/repertoire" },
          { label: "Endspiele", href: "/lernen/endspiele" },
        ],
        lessons: [
          lesson("advanced-beginner-pawn-ending", "lesson", "Bauernendspiel: den König aktivieren", "Im Bauernendspiel entscheidet die Aktivität des Königs oft mehr als ein zusätzlicher Bauer.", "Ein König, der in die gegnerische Bauernkette eindringt, kann einen Freibauern schaffen.", "Finde den Königszug, der die Bauernmehrheit in Bewegung bringt.", "Der König dringt auf das Schlüsselfeld ein und erzwingt eine Bauernstruktur, die einen Freibauern ermöglicht.", puzzle("endgame-advanced-beginner-pawn")),
          lesson("advanced-beginner-passed-pawn", "exercise", "Turmendspiel: aktive Schwerfigur", "Ein aktiver Turm hinter dem Freibauern ist meist wirksamer als passives Verteidigen.", "Der Turm kann eine Reihe besetzen und zugleich den eigenen Bauernlauf unterstützen.", "Nutze die Aktivität des Turms, um den gegnerischen König zu binden.", "Der Turm gewinnt ein wichtiges Feld und zwingt den König in die Verteidigung, während der eigene Freibauer vorankommt.", puzzle("endgame-advanced-beginner-rook")),
          lesson("advanced-beginner-promotion", "checkpoint", "Springerendspiel: den Freibauern stoppen", "Im Springerendspiel muss der König den Freibauern unterstützen, ohne dem gegnerischen Springer ein Tempo zu schenken.", "Ein rechtzeitiger Königszug kann den Bauern stützen und gleichzeitig ein gegnerisches Schlüsselfeld kontrollieren.", "Berechne die Folge, die den eigenen Bauern voranbringt und den gegnerischen Plan stoppt.", "Der Bauernvorstoß gewinnt ein Tempo; der Springer muss reagieren, bevor der Freibauer weiter vorrücken kann.", puzzle("endgame-advanced-beginner-minor")),
        ],
      },
    ],
  },
  intermediate: {
    skillLevel: "intermediate",
    title: "Dein Weg zum besseren Schach",
    tagline: "Varianten präziser berechnen und strategische Ideen in konkrete Züge übersetzen.",
    islands: [
      {
        id: "calculation",
        title: "Variantenberechnung",
        subtitle: "Kandidatenzüge, Zwischenzüge, Konsequenzen",
        description: "Du lernst, mehrere Kandidaten zu vergleichen und die kritischen Antworten des Gegners einzubeziehen.",
        relatedTraining: [{ label: "Eröffnungen", href: "/repertoire" }],
        lessons: [
          lesson("intermediate-opening-candidate", "lesson", "Den zentralen Hebel berechnen", "Im offenen Sizilianer muss der zentrale Vorstoß vorbereitet und seine Antwortfolge mitgerechnet werden.", "Nach ...d6 und ...c5xd4 kann d4 die Stellung öffnen, wenn die Entwicklung den zentralen Tausch unterstützt.", "Öffne das Zentrum mit dem vorbereiteten Bauernhebel.", "d4 tauscht den zentralen Bauern und aktiviert die Figuren. Entscheidend ist, dass die Folge mit Nxd4 vorbereitet wurde.", customFromMoves(["e2e4", "c7c5", "g1f3", "d7d6"], "d2d4")),
          lesson("intermediate-intermezzo", "exercise", "Ruy-Lopez-Plan berechnen", "Ein Eröffnungsplan besteht aus einer Zugfolge: König sichern, Turm verbinden und dann das Zentrum öffnen.", "Im Spanischen unterstützt Re1 den e-Bauern und bereitet oft d4 vor.", "Vervollständige den Plan mit dem Turmzug, der den zentralen Vorstoß unterstützt.", "Re1 verbindet den Turm mit dem Zentrum und stützt e4. Danach kann Weiß den passenden Moment für d4 wählen.", customFromMoves(["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1", "f8e7"], "f1e1")),
          lesson("intermediate-calculation-checkpoint", "checkpoint", "Im Damengambit abtauschen", "Im geschlossenen Zentrum musst du abwägen, ob ein Abtausch die gegnerische Struktur schwächt oder Linien öffnet.", "Der Tausch auf d5 kann den Gegner zu einem isolierten oder rückständigen Bauern zwingen.", "Führe den zentralen Abtausch aus und achte auf die entstehende Bauernstruktur.", "cxd5 löst die Spannung im Zentrum auf. Die Folge ist eine klarere Struktur, die anschließend strategisch bewertet werden muss.", customFromMoves(["d2d4", "d7d5", "c2c4", "e7e6", "b1c3", "g8f6"], "c4d5")),
        ],
      },
      {
        id: "plans",
        title: "Bauernstrukturen & Figurenkoordination",
        subtitle: "Schwächen schaffen, Linien öffnen, Kräfte bündeln",
        description: "Du arbeitest mit langfristigen Stellungsmerkmalen und suchst den Moment, in dem daraus konkrete Taktik wird.",
        relatedTraining: [{ label: "Taktikaufgaben", href: "/taktik" }],
        lessons: [
          lesson("intermediate-coordination", "lesson", "Figuren gemeinsam einsetzen", "Eine aktive Stellung entsteht, wenn mehrere Figuren dieselbe Schwäche angreifen und sich gegenseitig decken.", "Ein Springer kann ein Feld blockieren, während Dame und Turm die dahinterliegende Linie nutzen.", "Verbessere die Koordination und löse dann die taktische Spannung auf.", "Der Zug bringt die Figuren in eine gemeinsame Angriffslinie und schafft eine nicht mehr zu verteidigende Drohung.", puzzle("tactics-extra-04223")),
          lesson("intermediate-prophylaxis", "exercise", "Die gegnerische Idee verhindern", "Prophylaxe bedeutet, den wichtigsten gegnerischen Plan zu erkennen und ihm rechtzeitig ein Feld oder eine Linie zu nehmen.", "Ein ruhiger Verteidigungszug kann einen Angriff stoppen und zugleich eine eigene Gabel vorbereiten.", "Finde den Zug, der die gegnerische Drohung neutralisiert und aktiv bleibt.", "Die Lösung pariert zuerst die konkrete Drohung. Danach entscheidet der taktische Gegenschlag.", puzzle("tactics-extra-04570")),
          lesson("intermediate-sacrifice", "checkpoint", "Verdeckte Kräfte nutzen", "Ein Abzugsangriff wird stärker, wenn die wegziehende Figur zugleich eine zweite Drohung schafft.", "Ein Springer kann eine Linie öffnen und gleichzeitig ein wichtiges Verteidigungsfeld verlassen.", "Finde den Zug, der die dahinterliegende Figur mit Tempo aktiviert.", "Der Zug öffnet die Angriffslinie und zwingt den Gegner, eine zweite Drohung zu beachten.", puzzle("tactics-extra-30029")),
        ],
      },
      {
        id: "endgame-repertoire",
        title: "Endspieltechnik & Repertoire",
        subtitle: "Königsaktivität, Freibauern, praktische Pläne",
        description: "Du bewertest Endspieltempo und überträgst deine strategischen Entscheidungen in konkrete Umwandlungs- oder Gewinnpläne.",
        relatedTraining: [
          { label: "Endspiele", href: "/lernen/endspiele" },
          { label: "Partien analysieren", href: "/analyse" },
        ],
        lessons: [
          lesson("intermediate-pawn-structure", "lesson", "Bauernmehrheit verwerten", "Im Bauernendspiel kommt es darauf an, eine Mehrheit in einen Freibauern umzuwandeln, ohne den eigenen König abzuschneiden.", "Ein entfernter Freibauer kann den gegnerischen König binden, während der eigene König am anderen Flügel eindringt.", "Wähle die Bauernfolge, die einen Freibauern mit Tempo schafft.", "Die Lösung nutzt das Tempo der Bauernmehrheit und zwingt den König, zwischen zwei Flügeln zu wählen.", puzzle("endgame-intermediate-pawn")),
          lesson("intermediate-advanced-pawn", "exercise", "Umwandlung mit taktischer Folge", "In komplizierten Endspielen muss der Freibauer oft mit einem Schach oder einer Ablenkung vorbereitet werden.", "Ein Zwischenzug kann den Verteidiger vom Umwandlungsfeld wegziehen.", "Berechne die Folge bis zur Umwandlung und sichere den König gegen Gegenschach.", "Die Zugfolge lenkt den König ab und ermöglicht danach die Umwandlung des Freibauern.", puzzle("endgame-intermediate-promotion")),
          lesson("intermediate-endgame-checkpoint", "checkpoint", "Mattnetz im Endspiel", "Wenn Schwerfiguren und König zusammenarbeiten, kann ein Mattnetz den materiellen Vorteil direkt verwerten.", "Ein Schachgebot kann den König auf ein Feld zwingen, an dem die nächste Figur den Fluchtweg schließt.", "Finde die forcierte Mattfolge.", "Die Folge bringt die Figuren auf die entscheidenden Felder und lässt dem König keine Flucht.", puzzle("endgame-intermediate-mate")),
        ],
      },
    ],
  },
  advanced: {
    skillLevel: "advanced",
    title: "Dein Weg zum besseren Schach",
    tagline: "Tiefe Berechnung, strategische Prophylaxe und technische Verwertung.",
    islands: [
      {
        id: "deep-calculation",
        title: "Tiefenberechnung & komplexe Taktik",
        subtitle: "Forcierte Varianten, Opfer, präzise Reihenfolge",
        description: "Du untersuchst taktische Wendepunkte und entscheidest, welche Variante auch gegen die beste Verteidigung trägt.",
        relatedTraining: [{ label: "Eröffnungen", href: "/repertoire" }],
        lessons: [
          lesson("advanced-opening-sacrifice", "lesson", "Den Raumvorteil sichern", "Im Königsinder muss der Raumvorteil gegen Gegenspiel am Königsflügel abgewogen werden.", "Der Vorstoß d5 schließt die Stellung und gibt Weiß Raum, während Schwarz neue Hebel suchen muss.", "Schließe das Zentrum und halte die Stellung unter Kontrolle.", "d5 begrenzt die schwarze Figurenaktivität und sichert den Raumvorteil. Danach kann Weiß am Königsflügel weiterarbeiten.", customFromMoves(["d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6", "g1f3", "e8g8", "f1e2", "e7e5"], "d4d5")),
          lesson("advanced-fork", "exercise", "Die Flügelinitiative vorbereiten", "In der Najdorf-Struktur unterstützt die Bauernformation den Angriff am Königsflügel und verlangt genaue Zugfolge.", "Be3 und f3 bilden ein stabiles Zentrum; nach ...Be7 kann die Dame d2 die Entwicklung koordinieren.", "Vervollständige den Plan und verbinde die Figuren für den Angriff.", "Dd2 unterstützt die Entwicklung und bereitet lange Rochade oder den Vorstoß g4 vor, ohne den eigenen König im Zentrum zu lassen.", customFromMoves(["e2e4", "c7c5", "g1f3", "d7d6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "a7a6", "c1e3", "e7e6", "f2f3", "f8e7"], "d1d2")),
          lesson("advanced-pin", "checkpoint", "Den zentralen Durchbruch timen", "Der Durchbruch d4 ist nur dann stark, wenn die Figuren bereitstehen und der König sicher ist.", "In der Spanischen Partie stützt Re1 den e-Bauern, während c3 den Vorstoß d4 vorbereitet.", "Öffne das Zentrum im richtigen Moment.", "d4 nutzt die vorbereitete Bauernstütze und öffnet Linien für die aktiven Figuren.", customFromMoves(["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1", "f8e7", "f1e1", "b7b5", "a4b3", "d7d6", "c2c3", "e8g8"], "d2d4")),
        ],
      },
      {
        id: "evaluation",
        title: "Stellungsbewertung & Prophylaxe",
        subtitle: "Dynamisches Gleichgewicht, Schwächen, Gegenspiel",
        description: "Du beurteilst, welche Ressourcen für beide Seiten wichtig sind, und schränkst das gegnerische Gegenspiel ein.",
        relatedTraining: [{ label: "Taktikaufgaben", href: "/taktik" }],
        lessons: [
          lesson("advanced-sacrifice", "lesson", "Kompensation statt Material zählen", "Bei einem Qualitäts- oder Figurenopfer musst du Aktivität, Königssicherheit und dauerhaft schwache Felder gemeinsam bewerten.", "Ein aktives Läuferpaar und ein offener König können mehr wiegen als ein kurzfristiger Materialvorteil.", "Finde die Fortsetzung, die die Initiative in einen dauerhaften Vorteil überführt.", "Die Lösung hält den gegnerischen König unter Druck und verhindert, dass die Mehrfigur zur Verteidigung zurückkehrt.", puzzle("tactics-extra-35242")),
          lesson("advanced-discovered", "exercise", "Zwischenzug und Abwicklung", "Stellungsbewertung heißt auch, nach Zwischenzügen zu suchen, die eine scheinbar sichere Verteidigung überlasten.", "Eine Gabel kann den Verteidiger von der wichtigen Linie ablenken und den Abtausch erzwingen.", "Berechne den Zwischenzug, der die Verteidigung auseinandernimmt.", "Der Zwischenzug zwingt eine Figur von ihrer Deckungsaufgabe weg; danach wird die zweite Schwäche angreifbar.", puzzle("tactics-extra-34531")),
          lesson("advanced-defense", "checkpoint", "Die gebundene Figur überlasten", "Prophylaxe beginnt mit dem gegnerischen Plan; Taktik entscheidet, wenn eine Figur mehrere Aufgaben nicht mehr erfüllen kann.", "Ein zusätzlicher Angriff auf den Fesselungsanker kann gleichzeitig eine zweite Drohung schaffen.", "Erhöhe den Druck und nutze den Moment, in dem die Verteidigung überlastet ist.", "Die Lösung zwingt den Verteidiger, eine seiner Aufgaben aufzugeben, und nutzt die dadurch entstehende taktische Schwäche.", puzzle("tactics-extra-34708")),
        ],
      },
      {
        id: "practical-endgames",
        title: "Anspruchsvolle Endspiele & Praxis",
        subtitle: "Freibauern, Umwandlung, praktische Entscheidungen",
        description: "Du übst, Endspielvorteile trotz Gegenspiel technisch durchzusetzen und die richtige Abwicklung zu wählen.",
        relatedTraining: [
          { label: "Endspiele", href: "/lernen/endspiele" },
          { label: "Partien analysieren", href: "/analyse" },
        ],
        lessons: [
          lesson("advanced-pawn-endgame", "lesson", "Mehrheit gegen Gegenspiel", "Ein Freibauer gewinnt nicht automatisch: Berechne, ob das gegnerische Gegenspiel schneller ist.", "Wenn beide Seiten einen Freibauern haben, entscheidet oft ein Tempo oder ein Zwischenzug des Königs.", "Wähle die Abwicklung, bei der dein Freibauer zuerst entscheidet.", "Die Lösung berücksichtigt das gegnerische Gegenspiel und setzt den Freibauern erst im richtigen Moment in Bewegung.", puzzle("endgame-advanced-pawn")),
          lesson("advanced-promotion", "exercise", "Turmendspiel: Aktivität vor Material", "Im Turmendspiel ist die Aktivität des Königs und des Turms oft wichtiger als ein passiver Mehrbauer.", "Ein aktiver Turm kann die gegnerische Bauernmehrheit binden und zugleich den eigenen König unterstützen.", "Finde die aktive Verteidigung, die den Gegner am Fortschritt hindert.", "Der aktive Zug verhindert den gegnerischen Bauernvorstoß und schafft ein wichtiges Tempo für den eigenen König.", puzzle("endgame-advanced-rook")),
          lesson("advanced-endgame-checkpoint", "checkpoint", "König und Turm koordinieren", "Ein technischer Gewinn entsteht, wenn König, Turm und Bauern dieselben Felder kontrollieren.", "Ein Königszug kann die gegnerische Figur aus der Verteidigung drängen, bevor der Turm eindringt.", "Führe die Zugfolge aus, die den Endspielvorteil verwertet.", "Die Folge verbessert zuerst die Königstellung und nutzt dann den aktiven Turm, um die gegnerische Verteidigung zu überlasten.", puzzle("endgame-advanced-rook-activity")),
        ],
      },
    ],
  },
  expert: {
    skillLevel: "expert",
    title: "Dein Weg zum besseren Schach",
    tagline: "Komplexe Berechnung, dynamisches Gleichgewicht und Endspielpräzision.",
    islands: [
      {
        id: "expert-calculation",
        title: "Komplexe Berechnung",
        subtitle: "Kandidatenzüge, Zwischenzüge, forcierte Folgen",
        description: "Du analysierst Stellungen mit mehreren plausiblen Ressourcen und suchst die präzise Zugreihenfolge.",
        relatedTraining: [{ label: "Eröffnungen", href: "/repertoire" }],
        lessons: [
          lesson("expert-opening-preparation", "lesson", "Sveshnikov: das Feld b5 sichern", "In der Sveshnikov-Variante ist das Feld b5 ein wichtiger Vorposten für den Springer.", "Nach ...e5 kann der Springer von d4 nach b5 springen und Druck auf d6 und c7 ausüben.", "Setze den Springer auf den Vorposten und prüfe die Folge.", "Sdb5 nutzt das geschwächte Feld d6 und zwingt Schwarz, die Stellung konkret zu verteidigen.", customFromMoves(["e2e4", "c7c5", "g1f3", "b8c6", "d2d4", "c5d4", "f3d4", "g8f6", "b1c3", "e7e5"], "d4b5")),
          lesson("expert-fork", "exercise", "Spanisch: den Durchbruch timen", "Ein vorbereiteter Durchbruch ist stärker, wenn Figuren und Bauern ihn gemeinsam tragen.", "Im geschlossenen Spanier kann d4 das Zentrum öffnen, sobald der König sicher und der Turm auf e1 steht.", "Öffne das Zentrum mit dem vorbereiteten Bauernhebel.", "d4 nutzt die Unterstützung der Figuren und zwingt Schwarz, die zentrale Spannung aufzulösen.", customFromMoves(["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6", "b5a4", "g8f6", "e1g1", "f8e7", "f1e1", "b7b5", "a4b3", "d7d6", "c2c3", "e8g8"], "d2d4")),
          lesson("expert-pin", "checkpoint", "Katalanisch: den Mehrbauern begrenzen", "Im Katalanischen kann ein Mehrbauer auf c4 weniger wichtig sein als die Kontrolle über den Damenflügel.", "a4 erschwert ...b5 und begrenzt die Möglichkeit, den Bauern auf c4 zu halten.", "Finde den prophylaktischen Zug gegen den Bauernvorstoß ...b5.", "a4 nimmt dem Gegner Raum am Damenflügel und erschwert, den Mehrbauern zu behaupten.", customFromMoves(["d2d4", "g8f6", "c2c4", "e7e6", "g2g3", "d7d5", "f1g2", "f8e7", "g1f3", "e8g8", "e1g1", "d5c4", "d1c2", "a7a6"], "a2a4")),
        ],
      },
      {
        id: "dynamic-balance",
        title: "Dynamisches Gleichgewicht",
        subtitle: "Initiative, Material, langfristige Schwächen",
        description: "Du bewertest nicht nur die statische Stellung, sondern auch Initiative, Königssicherheit und die Haltbarkeit des Gegenspiels.",
        relatedTraining: [{ label: "Taktikaufgaben", href: "/taktik" }],
        lessons: [
          lesson("expert-sacrifice", "lesson", "Gabel in der Hauptvariante", "Im dynamischen Gleichgewicht kann eine Gabel mit Tempo die gegnerische Koordination brechen.", "Ein Zwischenzug gegen die Dame kann eine zweite Figur ungeschützt zurücklassen.", "Finde den forcierten Doppelangriff und sichere den Vorteil.", "Der Angriff zwingt die Antwort und nutzt die zurückbleibende Schwäche.", puzzle("tactics-extra-40567")),
          lesson("expert-passed-pawn", "exercise", "Fesselung gegen Gegenspiel", "Eine Fesselung ist nur dann dauerhaft, wenn die gegnerische Seite kein aktives Gegenspiel erhält.", "Ein genauer Zug kann die Fesselung nutzen und zugleich eine zweite Schwäche schaffen.", "Berechne die präzise Fortsetzung gegen die beste Verteidigung.", "Die Lösung hält den Druck aufrecht und nutzt die gebundene Figur, bevor sie sich befreien kann.", puzzle("tactics-extra-41316")),
          lesson("expert-discovered-attack", "checkpoint", "Opfer für Initiative bewerten", "Bewerte ein Opfer anhand der forcierenden Folge, nicht nur nach dem Materialstand.", "Ein Opfer mit Tempo kann den König in eine Linie ziehen und die verbliebenen Figuren aktivieren.", "Führe die Kombination aus und prüfe, ob die Initiative anhält.", "Die Folge zwingt den König in eine ungünstige Stellung und wandelt das investierte Material in einen konkreten Angriff um.", puzzle("tactics-extra-41353")),
        ],
      },
      {
        id: "master-endgames",
        title: "Endspieltheorie & Meisterpartien",
        subtitle: "Zugzwang, Verteidigungsressourcen, technische Präzision",
        description: "Du trainierst anspruchsvolle Endspielentscheidungen, bei denen ein Tempo oder eine Verteidigungsressource den Ausgang verändert.",
        relatedTraining: [
          { label: "Endspiele", href: "/lernen/endspiele" },
          { label: "Partien analysieren", href: "/analyse" },
        ],
        lessons: [
          lesson("expert-pawn-endgame", "lesson", "Opposition im Bauernendspiel", "Im präzisen Bauernendspiel zählt jedes Tempo; der König muss die kritischen Felder erreichen, ohne den eigenen Bauernlauf zu blockieren.", "Ein scheinbarer Wartezug kann den Gegner in Zugzwang bringen und den Freibauern durchlaufen lassen.", "Finde die Zugfolge, die Opposition und Bauernlauf miteinander verbindet.", "Die Lösung nutzt den richtigen Moment für den Königsschritt und zwingt den Gegner, ein Schlüsselfeld aufzugeben.", puzzle("endgame-expert-pawn")),
          lesson("expert-defense", "exercise", "Verteidigungsressource im Endspiel", "Eine starke Verteidigung löst nicht nur die Drohung, sondern schafft eine eigene Ressource.", "Ein aktiver König kann den gegnerischen Freibauern stoppen und gleichzeitig einen Gegenbauern unterstützen.", "Finde die präzise Verteidigung gegen den Umwandlungsplan.", "Der Zug hält die Stellung zusammen und nutzt die aktive Königstellung, um den gegnerischen Plan zu neutralisieren.", puzzle("endgame-expert-defense")),
          lesson("expert-endgame-checkpoint", "checkpoint", "Technische Verwertung", "Im anspruchsvollen Endspiel musst du zwischen direktem Gewinnversuch und sicherer Abwicklung unterscheiden.", "Ein forcierter Tausch kann den gegnerischen König abschneiden und den eigenen Freibauern entscheidend unterstützen.", "Berechne die Abwicklung bis zu einer gewonnenen Stellung.", "Die Lösung erzwingt die günstige Abwicklung und nutzt die Aktivität der verbleibenden Figuren für den Gewinn.", puzzle("endgame-expert-rook")),
        ],
      },
    ],
  },
};

export function getLearningThemeLabel(themes: string[] = []): string {
  const labels: Record<string, string> = {
    advancedPawn: "Freibauer",
    discoveredAttack: "Abzugsangriff",
    discoveredCheck: "Abzugsschach",
    defensiveMove: "Verteidigungszug",
    endgame: "Endspiel",
    fork: "Gabel",
    hangingPiece: "Ungedeckte Figur",
    opening: "Eröffnung",
    pin: "Fesselung",
    pawnEndgame: "Bauernendspiel",
    sacrifice: "Opfer",
    skewer: "Spieß",
    zugzwang: "Zugzwang",
  };
  const theme = themes.find((candidate) => labels[candidate]);
  return theme ? labels[theme] : "Taktische Stellung";
}
