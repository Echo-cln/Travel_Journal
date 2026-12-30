package cn.edu.scut.fieldatlas;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONArray;
import org.json.JSONObject;

/** Each visit is one independent SQLite row. Saves replace the snapshot in one transaction. */
final class JournalStore extends SQLiteOpenHelper {
    JournalStore(Context context) { super(context, "travel_journal.db", null, 1); }
    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE visit (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
    }
    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {}
    synchronized String load() {
        JSONArray rows = new JSONArray();
        try (Cursor c = getReadableDatabase().query("visit", new String[]{"payload"}, null, null, null, null, "id")) {
            while (c.moveToNext()) rows.put(new JSONObject(c.getString(0)));
            return rows.toString();
        } catch (Exception e) { return null; }
    }
    synchronized boolean save(String raw) {
        if (raw == null || raw.length() > 20_000_000) return false;
        try {
            JSONArray rows = new JSONArray(raw);
            SQLiteDatabase db = getWritableDatabase();
            db.beginTransaction();
            try {
                db.delete("visit", null, null);
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject row = rows.getJSONObject(i);
                    // Bounded rows avoid oversized Android CursorWindow entries.
                    String payload = row.toString();
                    if (payload.length() > 800_000) throw new IllegalArgumentException("Record too large");
                    ContentValues values = new ContentValues();
                    values.put("id", row.getString("id"));
                    values.put("payload", payload);
                    db.insertOrThrow("visit", null, values);
                }
                db.setTransactionSuccessful();
            } finally { db.endTransaction(); }
            return true;
        } catch (Exception e) { return false; }
    }
}
