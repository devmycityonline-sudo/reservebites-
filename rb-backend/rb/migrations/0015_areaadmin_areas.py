from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0014_alter_notification_type_alter_user_role_areaadmin_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='areaadmin',
            name='areas',
            field=models.JSONField(default=list),
        ),
    ]
