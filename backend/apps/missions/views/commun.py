from ..permissions import Droits


class DroitsMixin:
    """Droits calculés une fois par requête."""

    @property
    def droits(self):
        if not hasattr(self, "_droits"):
            self._droits = Droits(self.request.user)
        return self._droits

    def valider(self, classe, **options):
        serializer = classe(data=self.request.data, **options)
        serializer.is_valid(raise_exception=True)
        return serializer.validated_data

    def journaliser(self, action, **details):
        """Précise la ligne du journal d'audit écrite par le middleware."""
        self.request._request.audit = {
            "action": action,
            "objet_type": "mission",
            "details": details,
        }
