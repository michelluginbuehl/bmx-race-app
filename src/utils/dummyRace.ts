// Erfundene Fahrer, um das Rennformat in der Testumgebung ohne Eintippen durchzuspielen.
// Die Gruppengrössen decken die drei Formate ab: 4. Vorlauf (bis 8), A/B-Final (9–19) und Halbfinals (ab 20).
type DummyGroup = { boysAge: number; firstPlate: number; names: string[] };

export const DUMMY_RACE_NAME = "Dummy-Testrennen";
export const DUMMY_RACE_LOCATION = "Dummy-Piste";

const DUMMY_GROUPS: DummyGroup[] = [
  {
    boysAge: 8,
    firstPlate: 101,
    names: ["Luca Sprung", "Mia Kettenblatt", "Noah Pedal", "Elin Wellental", "Tim Bremse", "Jonas Doppel", "Lea Startgatter"],
  },
  {
    boysAge: 10,
    firstPlate: 201,
    names: [
      "Nico Steilkurve", "Sara Lenker", "Levin Speiche", "Finn Zielstrich", "Alina Rampe",
      "David Sattel", "Marco Felge", "Julia Handschuh", "Robin Vollgas", "Simon Gabel",
      "Laura Schlauch", "Elias Naben", "Kevin Table", "Nora Ventil", "Pascal Reifen",
    ],
  },
  {
    boysAge: 12,
    firstPlate: 301,
    names: [
      "Adrian Kurbel", "Bianca Helm", "Cedric Ritzel", "Dario Holeshot", "Emma Innenbahn", "Fabian Triple",
      "Gian Aussenbahn", "Hanna Schutzblech", "Ivan Manual", "Jan Zahnkranz", "Kim Trikot", "Leon Achse",
      "Manuel Stepup", "Nadja Klingel", "Oliver Rahmen", "Patrick Asphalt", "Quentin Gate", "Rahel Schraube",
      "Sven Windschatten", "Tobias Rhythmus", "Ursina Podest", "Valentin Lehm", "Yannick Schaltung",
    ],
  },
];

const GIRL_NAMES = ["Mia", "Elin", "Lea", "Sara", "Alina", "Julia", "Laura", "Nora", "Bianca", "Emma", "Hanna", "Kim", "Nadja", "Rahel", "Ursina"];

const createDummyRider = (name: string, plate: number, birthYear: number, gender: "B" | "G", cruiser: boolean) => ({
  name,
  plate: String(plate),
  birthYear,
  jahrgang: birthYear,
  gender,
  geschlecht: gender,
  club: plate % 2 ? "Dummy-Club Nord" : "Dummy-Club Süd",
  cruiser,
  isCruiser: cruiser,
  // Gleiche Kennung bei jedem Testrennen, damit die Dummys in der Teilnehmerliste nur einmal erscheinen.
  participantId: `dummy-${plate}`,
  masterId: `dummy-${plate}`,
});

export const createDummyRiders = (eventYear: number) => [
  ...DUMMY_GROUPS.flatMap(({ boysAge, firstPlate, names }) =>
    names.map((name, index) => {
      const gender = GIRL_NAMES.includes(name.split(" ")[0]) ? "G" : "B";
      // Girls fahren in derselben Kategorie wie ein Jahr jüngere Boys.
      const age = boysAge + (index % 2) + (gender === "G" ? 1 : 0);
      return createDummyRider(name, firstPlate + index, eventYear - age, gender, false);
    }),
  ),
  createDummyRider("Walter Grossrad", 901, eventYear - 40, "B", true),
];
