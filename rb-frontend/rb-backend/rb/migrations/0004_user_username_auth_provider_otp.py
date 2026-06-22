import django.db.models.deletion
from django.db import migrations, models


def copy_email_to_username(apps, schema_editor):
    User = apps.get_model('rb', 'User')
    for user in User.objects.all():
        if not user.username:
            user.username = user.email or f'user_{user.pk}'
            user.save(update_fields=['username'])


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0003_remove_user_updated_at_alter_user_phone_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='user',
            name='username',
            field=models.CharField(max_length=150, null=True, unique=True),
        ),
        migrations.RunPython(copy_email_to_username, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='user',
            name='username',
            field=models.CharField(max_length=150, unique=True),
        ),
        migrations.AlterField(
            model_name='user',
            name='email',
            field=models.EmailField(blank=True, null=True, unique=True),
        ),
        migrations.AlterField(
            model_name='user',
            name='phone',
            field=models.CharField(blank=True, max_length=20, null=True),
        ),
        migrations.AddField(
            model_name='user',
            name='auth_provider',
            field=models.CharField(
                choices=[
                    ('email_otp', 'Email OTP'),
                    ('google', 'Google'),
                    ('username_password', 'Username Password'),
                ],
                default='username_password',
                max_length=30,
            ),
        ),
        migrations.AddField(
            model_name='user',
            name='google_id',
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
        migrations.AlterField(
            model_name='restaurant',
            name='description',
            field=models.TextField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='restaurant',
            name='logo',
            field=models.URLField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name='restaurant',
            name='banner',
            field=models.URLField(blank=True, null=True),
        ),
        migrations.DeleteModel(
            name='OTPVerification',
        ),
        migrations.CreateModel(
            name='OTP',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('email', models.CharField(max_length=254)),
                ('otp', models.CharField(max_length=6)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('expires_at', models.DateTimeField()),
                ('is_used', models.BooleanField(default=False)),
            ],
            options={
                'db_table': 'otps',
            },
        ),
    ]
