import type { Lang } from "./i18n";
import type { categoryIds } from "./parts-copy";

type Category = (typeof categoryIds)[number];
export type BuyingNotes = Record<Category, string>;
type Editorial = { title: string; description: string; notes: BuyingNotes };

// Keep this page-only copy out of the conversion-report entry point.
export const partsEditorial: Record<Lang, Editorial> = {
  en: {
    title: "3D printer parts: how to choose nozzles, build plates and spares | FilaShift",
    description: "Choose your 3D printer to find replacement parts. Learn how to identify a nozzle, compare build plates and check PTFE tube dimensions before you buy.",
    notes: {
      nozzle: "On a cool nozzle, look for a stamped size or dots. Use the nozzle maker’s chart to read those marks. Match the nozzle series as well as the opening diameter; the slicer setting alone does not identify the installed part.",
      plate: "Start with the plate dimensions and mounting tabs. Then choose a smooth or textured finish for the underside of your print, and check the surface maker’s material guide for your filament.",
      tube: "ID is the inner diameter, where the filament runs. OD is the outer diameter, which must fit the coupler. Match both dimensions, the length and the shape of the ends to the tube you are replacing.",
      hotend: "Find the hotend part number in the service manual. Check whether the listing includes the heater and temperature sensor or just the metal body before comparing prices.",
      dryer: "If your filament has absorbed moisture, check its maker’s drying temperature and time. Look for a dryer that supports those settings and holds your spool, not just one labeled for the filament diameter.",
      clean: "Identify the surface you want to clean first. Use the plate or nozzle maker’s care guide to choose a tool or cleaner that will not damage its coating.",
      adhesion: "Check the instructions for your plate and filament together. Some combinations need no product; others call for a release layer so the print comes off without damaging the plate.",
      kit: "List the parts you actually need and compare their part numbers with the kit contents. A lower bundle price is only useful if it includes the right replacements.",
      feeder: "Read the model and revision on the feeder itself. Match the replacement to that unit’s parts diagram, not just to the name on the printer.",
    },
  },
  es: {
    title: "Piezas de impresoras 3D: cómo elegir boquillas, placas y repuestos | FilaShift",
    description: "Elige tu impresora 3D para buscar repuestos. Aprende a identificar la boquilla, comparar placas de impresión y comprobar las medidas del tubo de PTFE antes de comprar.",
    notes: {
      nozzle: "Con la boquilla fría, busca un número grabado o una serie de puntos. Consulta la tabla del fabricante para interpretarlos. Comprueba tanto la serie como el diámetro del orificio: el ajuste del laminador no identifica por sí solo la boquilla instalada.",
      plate: "Comprueba las dimensiones de la placa y las pestañas de sujeción. Elige un acabado liso o texturizado para la cara inferior de la pieza y consulta la guía de materiales de la placa para tu filamento.",
      tube: "El diámetro interior (ID) es el del conducto por el que pasa el filamento. El exterior (OD) debe encajar en el racor. Comprueba ambos diámetros, la longitud y la forma de los extremos.",
      hotend: "Busca la referencia del hotend en el manual de servicio. Antes de comparar precios, comprueba si la oferta incluye el calentador y el sensor de temperatura o solo el cuerpo metálico.",
      dryer: "Si el filamento ha absorbido humedad, consulta la temperatura y el tiempo de secado que recomienda el fabricante. Comprueba que el secador admite esos ajustes y que la bobina cabe dentro.",
      clean: "Identifica primero la superficie que quieres limpiar. Consulta las instrucciones de cuidado de la placa o la boquilla para elegir un producto o una herramienta que no dañe el recubrimiento.",
      adhesion: "Consulta las instrucciones para esa combinación de placa y filamento. Algunas no necesitan ningún producto; otras requieren una capa separadora para retirar la pieza sin dañar la placa.",
      kit: "Anota las piezas que necesitas y compara sus referencias con el contenido del kit. Un precio menor solo compensa si recibes los repuestos adecuados.",
      feeder: "Lee el modelo y la revisión en el propio alimentador. Busca el repuesto en el despiece de esa unidad, no solo por el nombre de la impresora.",
    },
  },
  de: {
    title: "3D-Drucker-Ersatzteile: Düsen, Druckplatten und Zubehör auswählen | FilaShift",
    description: "Wähle deinen 3D-Drucker, um Ersatzteile zu finden. So erkennst du den Düsentyp, vergleichst Druckplatten und prüfst die Maße von PTFE-Schläuchen vor dem Kauf.",
    notes: {
      nozzle: "Suche an der abgekühlten Düse nach einer eingeprägten Zahl oder Punkten. Entschlüssle die Markierung mit der Tabelle des Düsenherstellers. Vergleiche Baureihe und Bohrungsdurchmesser: Die Slicer-Einstellung allein verrät nicht, welche Düse eingebaut ist.",
      plate: "Prüfe zuerst die Maße der Platte und ihre Befestigungslaschen. Wähle für die Unterseite des Druckteils eine glatte oder strukturierte Oberfläche und prüfe, ob der Plattenhersteller sie für dein Filament empfiehlt.",
      tube: "ID bezeichnet den Innendurchmesser, durch den das Filament läuft. OD ist der Außendurchmesser, der zur Kupplung passen muss. Vergleiche beide Maße sowie die Länge und die Form der Schlauchenden.",
      hotend: "Suche im Wartungshandbuch nach der Teilenummer des Hotends. Prüfe vor dem Preisvergleich, ob Heizelement und Temperatursensor beiliegen oder nur der Metallkörper angeboten wird.",
      dryer: "Hat das Filament Feuchtigkeit aufgenommen, schau beim Hersteller nach Trocknungstemperatur und Dauer. Der Trockner sollte diese Einstellungen unterstützen und Platz für deine Spule bieten.",
      clean: "Welche Oberfläche möchtest du reinigen? Wähle Werkzeug oder Reiniger nach den Pflegehinweisen für die jeweilige Platte oder Düse, damit die Beschichtung unbeschädigt bleibt.",
      adhesion: "Prüfe die Hinweise für deine Kombination aus Platte und Filament. Manche benötigen kein Hilfsmittel, bei anderen erleichtert eine Trennschicht das Ablösen, ohne die Platte zu beschädigen.",
      kit: "Notiere die benötigten Teile und vergleiche ihre Teilenummern mit der Inhaltsliste. Ein günstiges Set lohnt sich nur, wenn die richtigen Ersatzteile enthalten sind.",
      feeder: "Lies Modell und Revision direkt am Zuführsystem ab. Suche das Ersatzteil in der Teilezeichnung dieser Einheit, nicht nur anhand des Druckernamens.",
    },
  },
  fr: {
    title: "Pièces pour imprimante 3D : choisir buses, plateaux et pièces de rechange | FilaShift",
    description: "Sélectionnez votre imprimante 3D pour trouver des pièces. Apprenez à identifier une buse, à comparer les plateaux et à vérifier les dimensions d’un tube PTFE avant l’achat.",
    notes: {
      nozzle: "Sur la buse froide, cherchez un nombre gravé ou des points. Déchiffrez ce marquage à l’aide du tableau du fabricant. Vérifiez la série et le diamètre de l’orifice : le réglage du trancheur ne suffit pas à identifier la buse installée.",
      plate: "Vérifiez d’abord les dimensions et les pattes de fixation. Choisissez une surface lisse ou texturée selon la finition voulue sous la pièce, puis vérifiez que le fabricant du plateau la recommande pour votre filament.",
      tube: "Le diamètre intérieur (ID) est celui du passage du filament. Le diamètre extérieur (OD) doit correspondre au raccord. Comparez les deux diamètres, la longueur et la forme des extrémités.",
      hotend: "Relevez la référence de la tête chauffante dans le manuel d’entretien. Avant de comparer les prix, vérifiez si l’offre comprend l’élément chauffant et la sonde de température ou seulement le corps métallique.",
      dryer: "Si le filament a absorbé de l’humidité, consultez la température et la durée de séchage conseillées par son fabricant. Vérifiez que le sécheur permet ces réglages et que la bobine y tient.",
      clean: "Quelle surface voulez-vous nettoyer ? Suivez les consignes d’entretien du plateau ou de la buse pour choisir un outil ou un nettoyant qui préserve le revêtement.",
      adhesion: "Consultez les consignes pour votre combinaison de plateau et de filament. Certaines ne nécessitent aucun produit ; d’autres demandent une couche de séparation pour décoller la pièce sans abîmer le plateau.",
      kit: "Notez les pièces dont vous avez besoin et comparez leurs références au contenu du kit. Un prix groupé n’est intéressant que si les bonnes pièces sont incluses.",
      feeder: "Relevez le modèle et la révision directement sur le chargeur. Cherchez la pièce sur la vue éclatée de ce chargeur plutôt que de vous fier au seul nom de l’imprimante.",
    },
  },
};
