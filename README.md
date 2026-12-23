# Unser Haushalt

Haushaltsplaner als Website: Ausgaben nach Fälligkeit, Spartöpfe, ETFs und Krypto. In diesem Repository stehen keine persönlichen Daten.

- **Daten:** in einer Firestore-Datenbank (Firebase, kostenloser Spark-Tarif). Lesen und schreiben dürfen nur die zwei Konten, deren Kennungen in den Regeln stehen (Vorlage: `firestore.rules`).
- **Verbindung:** `seite/konfig.js`.
- **Kurse:** Krypto kommt beim Öffnen direkt von CoinGecko. ETF-Kurse holt GitHub werktags viermal am Tag und schreibt sie in `seite/kurse.json`.
- **Neuer ETF:** ISIN in `etf-liste.json` ergänzen.
- **Sicherung:** in der App unter Start, „Sicherung speichern“. Diese Datei nie hier hochladen.
- **Datenbank-Code ändern:** `quelle/daten.js` bearbeiten, dann `npm install && npm run build`.
