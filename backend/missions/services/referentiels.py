"""Listes de référence du module, reprises du frontend et de la phase 1 (§ 4.1)."""

from django.db import transaction

from missions.models import ArticleMateriel, Fonction, Grade, TypeMission, TypeVehicule

ART_2 = "Dahir 1.17.71, art. 2"
TYPES_MISSION = [
    ("securisation_evenement", "Sécurisation d'événement", "Événement", ART_2),
    ("surveillance_frontaliere", "Surveillance frontalière", "Frontalière", ART_2),
    ("maintien_ordre", "Maintien de l'ordre public", "Ordre public", ART_2),
    ("assistance_populations", "Assistance aux populations", "Assistance", ART_2),
    ("escorte", "Escorte et convoi", "Escorte & convoi", ART_2),
    ("protection_site", "Protection de site sensible", "Site sensible", "Dahir 1.17.71, art. 24"),
    ("patrouille_rurale", "Patrouille rurale", "Patrouille rurale", "Dahir 1.17.71, art. 2 et 17"),
    ("secours_catastrophe", "Secours en catastrophe naturelle", "Secours", ART_2),
]
TYPES_VEHICULE = [
    ("tout_terrain", "Véhicule tout-terrain 4x4"),
    ("transport_troupes", "Camion de transport de troupes"),
    ("commandement", "Véhicule de commandement"),
    ("ambulance", "Ambulance"),
    ("citerne", "Camion-citerne"),
    ("minibus", "Minibus"),
]
FONCTION_CHEF, FONCTION_ADJOINT = "chef_mission", "adjoint_chef"
FONCTIONS = [
    (FONCTION_CHEF, "Chef de mission"),
    (FONCTION_ADJOINT, "Adjoint au chef de mission"),
    ("chef_groupe", "Chef de groupe"),
    ("transmissions", "Responsable transmissions"),
    ("logistique", "Responsable logistique"),
    ("infirmier", "Infirmier"),
    ("conducteur", "Conducteur"),
    ("agent", "Agent"),
]
# Dahir 1.17.71, art. 27 (grades, du plus élevé au moins élevé) et 28 (équivalence FAR).
# Libellés français fournis pour le projet.
GRADES = [
    ("ip_exceptionnelle", "Inspecteur principal de classe exceptionnelle", "inspecteur_principal", "Colonel"),
    ("ip_1", "Inspecteur principal de 1ère classe", "inspecteur_principal", "Colonel"),
    ("ip_2", "Inspecteur principal de 2ème classe", "inspecteur_principal", "Lieutenant-colonel"),
    ("ip_3", "Inspecteur principal de 3ème classe", "inspecteur_principal", "Commandant"),
    ("inspecteur_1", "Inspecteur de 1ère classe", "inspecteur", "Capitaine"),
    ("inspecteur_2", "Inspecteur de 2ème classe", "inspecteur", "Lieutenant"),
    ("inspecteur_3", "Inspecteur de 3ème classe", "inspecteur", "Sous-lieutenant"),
    ("ap_1", "Moussaïd principal de 1ère classe", "assistant_principal", "Adjudant-chef"),
    ("ap_2", "Moussaïd principal de 2ème classe", "assistant_principal", "Adjudant"),
    ("assistant_1", "Moussaïd de 1ère classe", "assistant", "Sergent-chef"),
    ("assistant_2", "Moussaïd de 2ème classe", "assistant", "Sergent"),
    ("moqaddem_chef", "Mokaddem-chef", "homme_de_rang", "Caporal-chef"),
    ("moqaddem", "Mokaddem", "homme_de_rang", "Caporal"),
    ("mokhazni", "Mokhazni", "homme_de_rang", "Soldat de 2e classe"),
]
# Modèle 3D de chaque grade, déduit de la table de l'art. 28 : les fichiers fournis portent les
# noms des grades FAR. Aucun modèle pour les hommes de rang ; « Colonel Major » est hors de la table.
MODELES_FAR = {
    "Colonel": "colonel",
    "Lieutenant-colonel": "lieutenant_colonel",
    "Commandant": "commandant",
    "Capitaine": "capitaine",
    "Lieutenant": "lieutenant",
    "Sous-lieutenant": "sous_lieutenant",
    "Adjudant-chef": "adjudant_chef",
    "Adjudant": "adjudant",
    "Sergent-chef": "sergent_chef",
    "Sergent": "sergent",
}
# Stock à zéro : la quantité détenue doit être saisie par un administrateur.
ARTICLES = [
    ("Radios portatives", "Transmissions"),
    ("Gilets pare-balles", "Protection"),
    ("Équipements de maintien de l’ordre", "Maintien de l'ordre"),
    ("Jumelles de vision nocturne", "Optique"),
    ("Trousses de premiers secours", "Secours"),
    ("Groupe électrogène", "Énergie"),
    ("Tentes et couvertures", "Hébergement"),
    ("Drone de surveillance", "Surveillance"),
]


@transaction.atomic
def importer_referentiels():
    """Ajoute les entrées manquantes, sans modifier les existantes. Renvoie le nombre d'ajouts."""
    ajouts = 0
    for code, libelle, court, base in TYPES_MISSION:
        ajouts += TypeMission.objects.get_or_create(
            code=code,
            defaults={
                "libelle": libelle,
                "libelle_court": court,
                "base_legale": base,
                "exige_site": code == "protection_site",
                "base_a_confirmer": code == "surveillance_frontaliere",
            },
        )[1]
    for code, libelle in TYPES_VEHICULE:
        ajouts += TypeVehicule.objects.get_or_create(code=code, defaults={"libelle": libelle})[1]
    for ordre, (code, libelle) in enumerate(FONCTIONS):
        ajouts += Fonction.objects.get_or_create(
            code=code,
            defaults={"libelle": libelle, "ordre": ordre, "est_chef": code == FONCTION_CHEF},
        )[1]
    for rang, (code, libelle, corps, equivalence) in enumerate(GRADES, start=1):
        ajouts += Grade.objects.get_or_create(
            code=code,
            defaults={
                "libelle": libelle,
                "corps": corps,
                "rang": rang,
                "equivalence_far": equivalence,
                "modele_3d": MODELES_FAR.get(equivalence),
            },
        )[1]
    for designation, categorie in ARTICLES:
        ajouts += ArticleMateriel.objects.get_or_create(
            designation=designation, defaults={"categorie": categorie}
        )[1]
    return ajouts
