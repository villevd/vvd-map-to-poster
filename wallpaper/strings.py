"""Text the wallpaper server sends to the window (Québec French). Text drawn by the page itself is in web/strings.js."""

RETRY = "Serveur de cartes occupé, nouvel essai dans {wait} s ({n}/{total})"
STARTING = "Démarrage"
DONE = "Carte prête"
SAVING = "Enregistrement"
NO_SCREENS = "Aucun écran détecté. Cet outil fonctionne sous Windows."
NOT_RENDERED = "Cette carte n’est pas encore prête."
NO_PREVIOUS = "Aucun ancien fond d’écran enregistré."
BAD_COORDS = "La latitude et la longitude doivent être des nombres, ou être vides pour chercher la ville."
BAD_REQUEST = "Requête invalide."

# (text to find in the poster script's output, label, progress 0..1). First match wins.
STAGES = [
    ("Rendering map", "Dessin de la carte", 0.82),
    ("Downloading buildings", "Téléchargement des bâtiments", 0.7),
    ("Downloading railways", "Téléchargement des chemins de fer", 0.55),
    ("Downloading parks", "Téléchargement des parcs", 0.4),
    ("Downloading water", "Téléchargement des plans d’eau", 0.25),
    ("Downloading street", "Téléchargement du réseau routier", 0.1),
    ("Using cached", "Données en cache", 0.5),
    ("Saving", "Enregistrement de l’image", 0.93),
]
RENDER_FAILED = "Le serveur de cartes est occupé. Réessayez dans quelques minutes."
